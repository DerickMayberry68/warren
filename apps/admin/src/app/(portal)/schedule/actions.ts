"use server";

import { requireAdmin } from "@/lib/auth";
import { schedulingCrew } from "@/lib/schedule-data";
import { centralInput, centralToday, parseCentral, statuses, validDay } from "@/lib/scheduling";
import { normalizePhone } from "@warren/ui";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

export type ScheduleState = { error?: string; message?: string; values?: Record<string,string>; staff?: string[] };
const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const uuid = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
function refresh(jobId: string) { revalidatePath("/schedule"); revalidatePath(`/schedule/jobs/${jobId}`); }

type Supabase = Awaited<ReturnType<typeof requireAdmin>>["supabase"];

async function openBookings(supabase: Supabase, jobId: string) {
  const { count, error } = await supabase.from("bookings").select("id",{count:"exact",head:true}).eq("job_id",jobId).eq("status","scheduled");
  return error ? null : count ?? 0;
}

// Job status must agree with the calendar: "Scheduled" needs a scheduled shop day or field visit,
// while "New" and "Completed" can't have any left.
function statusConflict(status: string, open: number) {
  if (status === "scheduled" && !open) return "Add a shop day or field visit on the job page to schedule this job. It will then show on the calendar.";
  if (status === "new" && open) return "This job has scheduled visits. Cancel them on the job page before moving it back to New.";
  if (status === "completed" && open) return "Complete or cancel this job's remaining scheduled visits before moving it to Completed.";
  return null;
}

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function saveJob(_state: ScheduleState, form: FormData): Promise<ScheduleState> {
  const { supabase } = await requireAdmin();
  const id = text(form, "id");
  const values = Object.fromEntries([...form.entries()].filter((entry):entry is [string,string]=>typeof entry[1]==="string"));
  const fail = (error: string): ScheduleState => ({ error, values });
  if (id && !uuid(id)) return fail("Invalid job. Reload and try again.");
  const job = {
    title: text(form,"title"), customer_name: text(form,"customer_name"), customer_email: text(form,"customer_email"),
    customer_phone: text(form,"customer_phone"), equipment: text(form,"equipment"), location: text(form,"location"),
    instructions: text(form,"instructions"), status: id ? text(form,"status") : "new",
    priority: text(form,"priority"), work_site: text(form,"work_site"), updated_at: new Date().toISOString(),
  };
  const missing = ([["title","job title"],["customer_name","customer name"],["customer_email","customer email"],["customer_phone","customer phone"],["equipment","equipment"],["location","address"],["instructions","job instructions"]] as const)
    .filter(([key]) => !job[key]).map(([,label]) => label);
  if (missing.length) return fail(`Enter the ${missing.join(", ")}.`);
  if (job.title.length>160 || job.customer_name.length>160) return fail("Keep the job title and customer name to 160 characters or fewer.");
  if (!(job.status in statuses) || !["normal","urgent"].includes(job.priority) || !["field","shop"].includes(job.work_site)) return fail("Choose a valid status, priority and work location.");
  if (job.customer_email.length>254 || !emailPattern.test(job.customer_email)) return fail("Enter a valid customer email. It's used to confirm the scheduled day.");
  const phone = normalizePhone(job.customer_phone);
  if (!phone) return fail("Enter a 10-digit customer phone number, like (870) 423-2037.");
  job.customer_phone = phone;
  if (job.equipment.length>500 || job.location.length>500 || job.instructions.length>5000) return fail("One of the job details is too long.");
  if (id) {
    const open = await openBookings(supabase, id);
    if (open === null) return fail("Unable to check this job's visits. Try again.");
    const conflict = statusConflict(job.status, open);
    if (conflict) return fail(conflict);
  }
  const result = id ? await supabase.from("jobs").update(job).eq("id",id).select("id").single() : await supabase.from("jobs").insert(job).select("id").single();
  if (result.error || !result.data) return fail("The job could not be saved. Reload and try again.");
  refresh(result.data.id);
  if (!id) redirect(`/schedule/jobs/${result.data.id}?created=1`);
  return { message: "Job saved." };
}

export async function moveJob(id: string, from: string, to: string): Promise<ScheduleState> {
  const { supabase } = await requireAdmin();
  if (!uuid(id) || !(from in statuses) || !(to in statuses)) return { error: "Invalid move. Reload and try again." };
  if (from === to) return {};
  const open = await openBookings(supabase, id);
  if (open === null) return { error: "Unable to check this job's visits. Try again." };
  // Completing a job finishes whatever it still has on the calendar (the user confirmed this on the board).
  const conflict = to === "completed" ? null : statusConflict(to, open);
  if (conflict) return { error: conflict };
  // Only move if the job is still where the user saw it, so a stale board can't overwrite someone else's change.
  const result = await supabase.from("jobs").update({ status: to, updated_at: new Date().toISOString() }).eq("id",id).eq("status",from).select("id").maybeSingle();
  if (result.error) return { error: "The job could not be moved. Try again." };
  if (!result.data) { refresh(id); return { error: "This job was changed by someone else. The board has been refreshed." }; }
  if (to === "completed" && open) {
    const visits = await supabase.from("bookings").update({ status: "completed", updated_at: new Date().toISOString() }).eq("job_id",id).eq("status","scheduled");
    if (visits.error) {
      await supabase.from("jobs").update({ status: from, updated_at: new Date().toISOString() }).eq("id",id).eq("status","completed");
      refresh(id);
      return { error: "The job's remaining visits couldn't be completed, so the job was left as it was. Try again." };
    }
  }
  refresh(id);
  const finished = to === "completed" && open ? ` ${open} remaining ${open === 1 ? "visit was" : "visits were"} marked completed too.` : "";
  return { message: `Moved to ${statuses[to as keyof typeof statuses]}.${finished}` };
}

export type DayJob = { jobId: string; number: number; title: string; customer: string; bookingIds: string[]; label: string };
export type ScheduleJobInput = { jobId: string; staffId: string; day: string; kind: string; start: string; end: string; override: boolean; replace: string[] };
export type ScheduleJobResult = { error?: string; message?: string; full?: { limit: number; jobs: DayJob[] } };

const clockLabel = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", hour: "numeric", minute: "2-digit" });

// Puts one job on one employee's day. When the day is already at the daily job limit, returns that
// day's jobs so the user can pick which to send back to New, then calls again with `replace`.
// Defaults for suggesting a field visit time. TODO(settings screen): let Warren change these.
const VISIT_MINUTES = 120;
const WORKDAY = { start: 8 * 60, end: 18 * 60 };
const TRAVEL_GAP_MINUTES = 30;
const hhmm = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

export type VisitSuggestion = { start?: string; end?: string; note?: string };

/**
 * The first open block of VISIT_MINUTES on an employee's day (8:00 AM–6:00 PM Central, on 15-minute
 * steps), leaving TRAVEL_GAP_MINUTES before and after their other field visits for driving.
 */
export async function suggestVisitTime(staffId: string, day: string): Promise<VisitSuggestion> {
  const { supabase } = await requireAdmin();
  if (!uuid(staffId) || !validDay(day)) return {};
  const { data, error } = await supabase.rpc("staff_day_jobs", { p_staff: staffId, p_day: day });
  if (error || !data) return {};
  // Minutes after midnight on `day`, clipped to the day for visits that start or end on another day.
  const at = (iso: string) => { const wall = centralInput(iso); return wall.slice(0, 10) < day ? 0 : wall.slice(0, 10) > day ? 24 * 60 : Number(wall.slice(11, 13)) * 60 + Number(wall.slice(14, 16)); };
  const busy = data.filter(row => row.kind === "field" && row.start_at && row.end_at).map(row => [at(row.start_at!), at(row.end_at!)] as const);
  let earliest = WORKDAY.start;
  if (day === centralToday()) {
    const now = centralInput(new Date().toISOString());
    earliest = Math.max(earliest, Math.ceil((Number(now.slice(11, 13)) * 60 + Number(now.slice(14, 16)) + 15) / 15) * 15);
  }
  for (let start = earliest; start + VISIT_MINUTES <= WORKDAY.end; start += 15) {
    const end = start + VISIT_MINUTES;
    if (busy.every(([from, to]) => end + TRAVEL_GAP_MINUTES <= from || start >= to + TRAVEL_GAP_MINUTES)) return { start: hhmm(start), end: hhmm(end) };
  }
  return { note: `No open ${VISIT_MINUTES / 60}-hour block between 8:00 AM and 6:00 PM that day. Pick a time, or choose another day.` };
}

export async function scheduleJob(input: ScheduleJobInput): Promise<ScheduleJobResult> {
  const { supabase } = await requireAdmin();
  const { jobId, staffId, day, kind, start, end, override } = input;
  const replace = [...new Set(input.replace)];
  if (!uuid(jobId) || !uuid(staffId) || !validDay(day) || !["field","shop"].includes(kind) || replace.some(id => !uuid(id))) return { error: "Choose a job, employee, day and type." };
  if (!(await schedulingCrew()).some(person => person.id === staffId)) return { error: "That employee no longer has staff access. Reload the page." };
  let startAt: string | null = null, endAt: string | null = null;
  if (kind === "field") {
    try { startAt = parseCentral(`${day}T${start}`); endAt = parseCentral(`${day}T${end}`); }
    catch (error) { return { error: error instanceof Error ? error.message : "Enter valid visit times." }; }
    if (endAt <= startAt) return { error: "The visit must end after it starts." };
  }
  const { data: job } = await supabase.from("jobs").select("job_number,title,location").eq("id",jobId).maybeSingle();
  if (!job) return { error: "This job no longer exists. Reload the page." };
  const { error } = await supabase.rpc("schedule_job", {
    p_job: jobId, p_kind: kind, p_start: startAt, p_end: endAt, p_day: kind === "shop" ? day : null, p_staff: staffId,
    // Several shop jobs on one day is normal, so only timed field visits are checked for overlaps.
    p_location: job.location, p_instructions: "", p_override: kind === "shop" || override, p_replace: replace,
  });
  if (error?.message.startsWith("Day full:")) {
    const [{ data: rows, error: dayError }, { data: settings }] = await Promise.all([
      supabase.rpc("staff_day_jobs", { p_staff: staffId, p_day: day }),
      supabase.from("scheduling_settings").select("daily_job_limit").maybeSingle(),
    ]);
    if (dayError || !rows) return { error: "That day is full, but its jobs could not be loaded. Try again." };
    const jobs = new Map<string, DayJob>();
    for (const row of rows) {
      if (row.job_id === jobId) continue;
      const label = row.kind === "field" && row.start_at ? `Field visit ${clockLabel.format(new Date(row.start_at))}` : "Shop work";
      const entry = jobs.get(row.job_id);
      if (entry) { entry.bookingIds.push(row.booking_id); if (!entry.label.includes(label)) entry.label += `, ${label}`; }
      else jobs.set(row.job_id, { jobId: row.job_id, number: row.job_number, title: row.title, customer: row.customer_name, bookingIds: [row.booking_id], label });
    }
    return { full: { limit: settings?.daily_job_limit ?? 4, jobs: [...jobs.values()] } };
  }
  if (error?.message.startsWith("Crew overlap:")) return { error: "This employee already has a field visit at that time. Pick another time, or tick “Allow overlapping times”." };
  if (error) return { error: error.message.startsWith("The day changed") || error.message.startsWith("This job is completed") ? error.message : "The job could not be scheduled. Reload and try again." };
  revalidatePath("/schedule", "layout");
  const sentBack = replace.length ? " Replaced jobs with no other visits are back to New." : "";
  return { message: `Job #${job.job_number} is scheduled.${sentBack}` };
}

export async function saveDailyLimit(_state: ScheduleState, form: FormData): Promise<ScheduleState> {
  const { supabase } = await requireAdmin();
  const limit = Number(text(form, "daily_job_limit"));
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) return { error: "Enter a whole number from 1 to 50." };
  const { error } = await supabase.from("scheduling_settings").update({ daily_job_limit: limit, updated_at: new Date().toISOString() }).eq("id", true);
  if (error) return { error: "The limit could not be saved. Try again." };
  revalidatePath("/schedule");
  return { message: `Daily limit is now ${limit} job${limit === 1 ? "" : "s"} per employee.` };
}

export async function saveBooking(_state: ScheduleState, form: FormData): Promise<ScheduleState> {
  const { supabase } = await requireAdmin();
  const id = text(form,"id"); const jobId = text(form,"job_id"); const kind = text(form,"kind");
  const crew = [...new Set(form.getAll("staff").map(String))]; const lead = text(form,"lead");
  const fail = (error:string):ScheduleState => ({error, values:Object.fromEntries([...form.entries()].filter((entry):entry is [string,string]=>typeof entry[1]==="string")), staff:crew});
  if (!uuid(jobId) || (id && !uuid(id)) || !["shop","field"].includes(kind)) return fail("Choose a valid job and type (field visit or shop days).");
  if (!crew.length || !crew.includes(lead)) return fail("Choose at least one assigned person and select a lead from that crew.");
  const eligible = new Set((await schedulingCrew()).map(person=>person.id));
  if (crew.some(person=>!eligible.has(person))) return fail("An assigned person no longer has staff access. Reload the page.");
  const location = text(form,"location"), instructions = text(form,"instructions");
  if (location.length>500 || instructions.length>2000) return fail("Location or instructions are too long.");
  let start: string | null=null, end: string | null=null, day: string | null=null, lastDay: string | null=null;
  if (kind==="field") {
    try { start=parseCentral(text(form,"start_at")); end=parseCentral(text(form,"end_at")); }
    catch(error) { return fail(error instanceof Error ? error.message : "Enter a valid start and end."); }
    if (end<=start) return fail("End time must be after start time.");
  } else {
    day=text(form,"start_day"); lastDay=text(form,"end_day");
    if (!validDay(day) || !validDay(lastDay) || lastDay<day) return fail("Enter a valid first and last shop day.");
  }
  const { data: job } = await supabase.from("jobs").select("status").eq("id",jobId).single();
  if (!job || job.status==="completed") return fail("Reopen this job before scheduling more work.");
  const { error } = await supabase.rpc("save_booking", {
    p_id: id || null, p_job: jobId, p_kind: kind, p_start: start, p_end: end,
    p_day: day, p_last_day: lastDay, p_staff: crew, p_lead: lead,
    p_location: location, p_instructions: instructions, p_override: form.get("override")==="on",
  });
  if (error) return fail(error.message.startsWith("Crew overlap:") ? error.message : "This couldn't be saved. It may have changed; reload and try again.");
  // A New job becomes Scheduled once it has a visit on the calendar.
  const promoted = job.status === "new" && !(await supabase.from("jobs").update({ status: "scheduled", updated_at: new Date().toISOString() }).eq("id",jobId).eq("status","new")).error;
  refresh(jobId);
  return { message: `${id ? "Schedule updated." : "Added to the schedule."}${promoted ? " The job is now Scheduled." : ""}` };
}

export async function finishBooking(_state: ScheduleState, form: FormData): Promise<ScheduleState> {
  const { supabase } = await requireAdmin();
  const id=text(form,"id"), job=text(form,"job_id"), status=text(form,"status");
  if (!status) return { error: "Select an outcome first. The visit is still scheduled." };
  if (!uuid(id) || !uuid(job) || !["completed","cancelled"].includes(status)) return { error: "Invalid visit update." };
  const result=await supabase.from("bookings").update({status,updated_at:new Date().toISOString()}).eq("id",id).eq("job_id",job).eq("status","scheduled").select("id").single();
  if(result.error) return {error:"This visit has changed. Reload and try again."};
  // Cancelling the last scheduled visit takes a Scheduled job off the calendar, so it goes back to New.
  let demoted = false;
  if (status === "cancelled" && (await openBookings(supabase, job)) === 0) {
    const update = await supabase.from("jobs").update({ status: "new", updated_at: new Date().toISOString() }).eq("id",job).eq("status","scheduled").select("id").maybeSingle();
    demoted = Boolean(update.data);
  }
  refresh(job);
  return {message: status==="completed" ? "Visit completed. The overall job status is unchanged." : demoted ? "Visit cancelled. No visits remain, so the job is back to New." : "Visit cancelled."};
}
