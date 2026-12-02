"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { geocodeAddress, routingConfigured } from "@/lib/google-routing";
import { schedulingCrew } from "@/lib/schedule-data";
import { centralInput, parseCentral, shiftDay, validDay } from "@/lib/scheduling";
import { loadKey, planAssignments, workDays, type DayLoad, type PlanJob, type Point, type Proposal, type Unplaced } from "@/lib/auto-assign";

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
  const { proposals, unplaced } = planAssignments({ jobs, staff, days, limit: settings.data?.daily_job_limit ?? 4, loads });
  return { proposals, unplaced, notes };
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
