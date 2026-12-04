"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { geocodeAddress, locateAddress, logRoutingError, optimizeTours, routingConfigured } from "@/lib/google-routing";
import { schedulingCrew } from "@/lib/schedule-data";
import { centralInput, parseCentral, shiftDay, validDay } from "@/lib/scheduling";
import { loadKey, planAssignments, SLOT_MINUTES, workDays, type DayLoad, type PlanJob, type Point, type Proposal, type Unplaced } from "@/lib/auto-assign";
import { buildFleetRequest, readFleetSolution, type FleetJob, type FleetVehicle } from "@/lib/fleet-assign";

const uuid = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const MAX_GEOCODES = 40;

export type ProposeInput = { start: string; days: number; staffId: string };
export type ProposeResult = { error?: string; proposals?: Proposal[]; unplaced?: Unplaced[]; notes?: string[] };

type Supabase = Awaited<ReturnType<typeof requireAdmin>>["supabase"];
type GeoJob = { id: string; location: string; geo_lat: number | null; geo_lng: number | null; geo_location: string | null };

/** Map points for jobs, geocoding (and caching) addresses that changed since they were last looked up. */
async function jobPoints(supabase: Supabase, jobs: GeoJob[], notes: string[]) {
  const points = new Map<string, Point | null>();
  const stale: GeoJob[] = [];
  for (const job of jobs) {
    if (job.geo_location === job.location) points.set(job.id, job.geo_lat !== null && job.geo_lng !== null ? { lat: job.geo_lat, lng: job.geo_lng } : null);
    else if (job.location) stale.push(job);
  }
  if (stale.length && !routingConfigured()) { notes.push("Map lookups aren't connected, so new addresses were scheduled by date only."); return points; }
  let failed = false;
  for (const job of stale.slice(0, MAX_GEOCODES)) {
    try {
      const point = await geocodeAddress(job.location, true);
      points.set(job.id, point);
      await supabase.from("jobs").update({ geo_lat: point?.lat ?? null, geo_lng: point?.lng ?? null, geo_location: job.location }).eq("id", job.id).eq("location", job.location);
    } catch { failed = true; }
  }
  if (failed) notes.push("Some addresses couldn't be looked up right now, so those jobs were scheduled by date only.");
  if (stale.length > MAX_GEOCODES) notes.push(`Only ${MAX_GEOCODES} new addresses are looked up per run; run it again to place the rest by area.`);
  return points;
}

function minutes(iso: string) { const wall = centralInput(iso); return Number(wall.slice(11, 13)) * 60 + Number(wall.slice(14, 16)); }
const hhmm = (total: number) => `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;

/** Field crews leave the shop no earlier than this and are back by WORKDAY_END (Central). */
const WORKDAY_START = "08:00";
const WORKDAY_END = "18:00";
type FixedVisits = Map<string, FleetVehicle["fixed"]>;

/**
 * Places mapped New field jobs with Google Route Optimization using real drive times: every employee's
 * weekday is a route from and back to the shop, around the visits they already have. Returns null when
 * the solver can't be used, so the caller falls back to the straight-line planner.
 */
async function planWithSolver(options: {
  jobs: PlanJob[]; staff: string[]; days: string[]; limit: number; loads: Map<string, DayLoad>; fixed: FixedVisits; notes: string[];
}): Promise<{ proposals: Proposal[]; unplaced: Unplaced[] } | null> {
  const { jobs, staff, days, limit, loads, fixed, notes } = options;
  const fallback = "so jobs were placed by straight-line distance instead of drive time.";
  if (!routingConfigured()) { notes.push(`Drive-time planning isn't connected, ${fallback}`); return null; }
  const depotAddress = process.env.WARREN_ROUTE_DEPOT_ADDRESS?.trim();
  if (!depotAddress) { notes.push(`The shop address (WARREN_ROUTE_DEPOT_ADDRESS) isn't set, ${fallback}`); return null; }
  try {
    const depot = await locateAddress(depotAddress);
    if (!depot || depot.approximate) { notes.push(`The shop address couldn't be matched exactly on the map, ${fallback}`); return null; }
    const vehicles: FleetVehicle[] = days.flatMap((day, dayIndex) => staff.map(staffId => ({
      staffId, day, dayIndex,
      start: parseCentral(`${day}T${WORKDAY_START}`), end: parseCentral(`${day}T${WORKDAY_END}`),
      capacity: limit - (loads.get(loadKey(staffId, day))?.jobs.size ?? 0),
      fixed: fixed.get(loadKey(staffId, day)) ?? [],
    })));
    if (!vehicles.some(vehicle => vehicle.capacity > 0)) return null;
    const fleetJobs: FleetJob[] = jobs.map(job => ({ id: job.id, point: job.point!, urgent: job.urgent, durationMinutes: SLOT_MINUTES }));
    const built = buildFleetRequest({ depot: depot.point, vehicles, jobs: fleetJobs, timeoutSeconds: 20 });
    const solution = readFleetSolution(await optimizeTours(built.body, 40000), built, fleetJobs);

    const byId = new Map(jobs.map(job => [job.id, job]));
    const routeEnds = new Map<string, number>();
    const proposals = solution.placements
      .sort((a, b) => a.start.localeCompare(b.start))
      .map(placement => {
        const job = byId.get(placement.jobId)!;
        // Whole 5-minute arrival times, never earlier than the previous new stop on the same route ends.
        const key = loadKey(placement.staffId, placement.day);
        const start = Math.max(Math.floor(minutes(placement.start) / 5) * 5, routeEnds.get(key) ?? 0);
        routeEnds.set(key, start + SLOT_MINUTES);
        const reason = placement.fromShop
          ? `First stop of ${placement.stops} · ${placement.driveMinutes} min from the shop`
          : `Stop ${placement.stop} of ${placement.stops} · ${placement.driveMinutes} min from the previous stop`;
        return {
          jobId: job.id, number: job.number, title: job.title, customer: job.customer, location: job.location, urgent: job.urgent,
          site: job.site, staffId: placement.staffId, day: placement.day, start: hhmm(start), end: hhmm(Math.min(start + SLOT_MINUTES, 24 * 60 - 1)), reason,
        } satisfies Proposal;
      });
    const unplaced = solution.skipped.map(id => {
      const job = byId.get(id)!;
      return { jobId: id, number: job.number, title: job.title, reason: `Didn't fit any employee's day (8:00 AM–6:00 PM, from and back to the shop) in the ${days.length} work days searched.` };
    });
    return { proposals, unplaced };
  } catch (error) {
    logRoutingError("auto-assign solver failed", error);
    notes.push(`Drive-time planning is unavailable right now, ${fallback}`);
    return null;
  }
}

export async function proposeAssignments(input: ProposeInput): Promise<ProposeResult> {
  const { supabase } = await requireAdmin();
  if (!validDay(input.start) || !Number.isInteger(input.days) || input.days < 1 || input.days > 31) return { error: "Choose a start day and how far ahead to look." };
  const crew = await schedulingCrew();
  const staff = (input.staffId ? crew.filter(person => person.id === input.staffId) : crew).map(person => person.id);
  if (!staff.length) return { error: input.staffId ? "That employee no longer has staff access. Reload the page." : "There is no crew to schedule." };
  const days = workDays(input.start, input.days);
  if (!days.length) return { error: "That range has no weekdays. Look further ahead." };
  const first = days[0], last = days.at(-1)!;

  const [newJobs, open, settings, booked] = await Promise.all([
    supabase.from("jobs").select("id,job_number,title,customer_name,location,priority,created_at,work_site,geo_lat,geo_lng,geo_location").eq("status", "new").order("created_at").limit(200),
    supabase.from("bookings").select("job_id").eq("status", "scheduled").limit(5000),
    supabase.from("scheduling_settings").select("daily_job_limit").maybeSingle(),
    supabase.from("bookings").select("id,job_id,kind,start_at,end_at,start_day,end_day,jobs(job_number,location,geo_lat,geo_lng,geo_location)").eq("status", "scheduled")
      .or(`and(kind.eq.field,start_at.lt.${parseCentral(shiftDay(last, 1) + "T00:00")},end_at.gt.${parseCentral(first + "T00:00")}),and(kind.eq.shop,start_day.lte.${last},end_day.gte.${first})`).limit(2000),
  ]);
  if (newJobs.error || open.error || booked.error) return { error: "The schedule couldn't be loaded. Try again." };
  const onCalendar = new Set(open.data.map(row => row.job_id));
  const candidates = newJobs.data.filter(job => !onCalendar.has(job.id));
  if (!candidates.length) return { proposals: [], unplaced: [], notes: ["There are no New jobs waiting to be scheduled."] };

  const assignments = booked.data.length
    ? await supabase.from("booking_assignments").select("booking_id,staff_id").in("booking_id", booked.data.map(row => row.id))
    : { data: [], error: null };
  if (assignments.error) return { error: "Crew assignments couldn't be loaded. Try again." };

  const notes: string[] = [];
  const bookedJobs = booked.data.flatMap(row => row.jobs ? [{ id: row.job_id, ...row.jobs }] : []);
  const points = await jobPoints(supabase, [...candidates.filter(job => job.work_site === "field"), ...new Map(bookedJobs.map(job => [job.id, job])).values()], notes);

  // What each employee already has on each day in range.
  const loads = new Map<string, DayLoad>();
  const fixed: FixedVisits = new Map();
  for (const booking of booked.data) {
    const [from, to] = booking.kind === "shop" ? [booking.start_day!, booking.end_day!] : [centralInput(booking.start_at!).slice(0, 10), centralInput(new Date(Date.parse(booking.end_at!) - 1).toISOString()).slice(0, 10)];
    for (const { staff_id } of assignments.data.filter(row => row.booking_id === booking.id)) {
      for (const day of days.filter(day => day >= from && day <= to)) {
        const key = loadKey(staff_id, day);
        const load = loads.get(key) ?? { jobs: new Set<string>(), busy: [], stops: [] };
        load.jobs.add(booking.job_id);
        if (booking.kind === "field") {
          load.busy.push([day === from ? minutes(booking.start_at!) : 0, day === to ? minutes(booking.end_at!) || 1440 : 1440]);
          const point = points.get(booking.job_id);
          if (point && booking.jobs) load.stops.push({ number: booking.jobs.job_number, point });
          (fixed.get(key) ?? fixed.set(key, []).get(key)!).push({
            start: day === from ? booking.start_at! : parseCentral(`${day}T00:00`),
            end: day === to ? booking.end_at! : parseCentral(`${shiftDay(day, 1)}T00:00`),
            point: point ?? null,
          });
        }
        loads.set(key, load);
      }
    }
  }

  const jobs: PlanJob[] = candidates.map(job => ({
    id: job.id, number: job.job_number, title: job.title, customer: job.customer_name, location: job.location,
    urgent: job.priority === "urgent", createdAt: job.created_at, site: job.work_site === "shop" ? "shop" : "field",
    point: job.work_site === "field" ? points.get(job.id) ?? null : null,
  }));
  const limit = settings.data?.daily_job_limit ?? 4;

  // Mapped field jobs go to the drive-time solver; shop drop-offs and unmapped addresses (or everything,
  // if the solver is unavailable) go to the straight-line planner, which also respects the solver's picks.
  const routed = jobs.filter(job => job.site === "field" && job.point);
  const solved = routed.length ? await planWithSolver({ jobs: routed, staff, days, limit, loads, fixed, notes }) : null;
  if (!solved) {
    const { proposals, unplaced } = planAssignments({ jobs, staff, days, limit, loads });
    return { proposals, unplaced, notes };
  }
  for (const proposal of solved.proposals) {
    const key = loadKey(proposal.staffId, proposal.day);
    const load = loads.get(key) ?? { jobs: new Set<string>(), busy: [], stops: [] };
    const start = Number(proposal.start.slice(0, 2)) * 60 + Number(proposal.start.slice(3, 5));
    load.jobs.add(proposal.jobId);
    load.busy.push([start, start + SLOT_MINUTES]);
    loads.set(key, load);
  }
  const rest = planAssignments({ jobs: jobs.filter(job => !routed.includes(job)), staff, days, limit, loads });
  const proposals = [...solved.proposals, ...rest.proposals]
    .sort((a, b) => a.day.localeCompare(b.day) || a.staffId.localeCompare(b.staffId) || a.start.localeCompare(b.start));
  return { proposals, unplaced: [...solved.unplaced, ...rest.unplaced], notes };
}

export type ApplyRow = { jobId: string; staffId: string; day: string; site: string; start: string; end: string };
export type ApplyResult = { results: Record<string, { ok: boolean; message: string }> };

/** Books each reviewed row through schedule_job, which re-checks the daily limit and overlaps. */
export async function applyAssignments(rows: ApplyRow[]): Promise<ApplyResult> {
  const { supabase } = await requireAdmin();
  const results: ApplyResult["results"] = {};
  const eligible = new Set((await schedulingCrew()).map(person => person.id));
  const valid = rows.filter(row => uuid(row.jobId)).slice(0, 200);
  const { data: jobs } = valid.length ? await supabase.from("jobs").select("id,job_number,status,location").in("id", valid.map(row => row.jobId)) : { data: [] };
  const byId = new Map((jobs ?? []).map(job => [job.id, job]));
  const { data: open } = valid.length ? await supabase.from("bookings").select("job_id").eq("status", "scheduled").in("job_id", valid.map(row => row.jobId)) : { data: [] };
  const alreadyBooked = new Set((open ?? []).map(row => row.job_id));

  for (const row of valid) {
    const job = byId.get(row.jobId);
    const fail = (message: string) => { results[row.jobId] = { ok: false, message }; };
    if (!job) { fail("This job no longer exists."); continue; }
    if (job.status !== "new" || alreadyBooked.has(row.jobId)) { fail("Already scheduled or no longer New. Skipped."); continue; }
    if (!uuid(row.staffId) || !eligible.has(row.staffId)) { fail("Choose an employee."); continue; }
    if (!validDay(row.day) || !["field", "shop"].includes(row.site)) { fail("Choose a day and type."); continue; }
    let start: string | null = null, end: string | null = null;
    if (row.site === "field") {
      try { start = parseCentral(`${row.day}T${row.start}`); end = parseCentral(`${row.day}T${row.end}`); }
      catch (error) { fail(error instanceof Error ? error.message : "Enter valid times."); continue; }
      if (end <= start) { fail("The visit must end after it starts."); continue; }
    }
    const { error } = await supabase.rpc("schedule_job", {
      p_job: row.jobId, p_kind: row.site, p_start: start, p_end: end, p_day: row.site === "shop" ? row.day : null, p_staff: row.staffId,
      p_location: job.location, p_instructions: "", p_override: row.site === "shop", p_replace: [],
    });
    if (error?.message.startsWith("Day full:")) fail("That employee's day is full now. Pick another day or use Schedule to swap.");
    else if (error?.message.startsWith("Crew overlap:")) fail("That time overlaps another field visit for this employee.");
    else if (error) fail("Couldn't be scheduled. Reload and try again.");
    else results[row.jobId] = { ok: true, message: `#${job.job_number} scheduled.` };
  }
  revalidatePath("/schedule", "layout");
  return { results };
}
