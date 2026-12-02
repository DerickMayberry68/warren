// Auto-assign planner: proposes a day, employee and time for each New job. Pure functions only,
// so the same inputs always give the same proposal. The admin reviews and edits it before applying.

export type Point = { lat: number; lng: number };
export type Site = "field" | "shop";

export type PlanJob = {
  id: string; number: number; title: string; customer: string; location: string;
  urgent: boolean; createdAt: string; site: Site; point: Point | null;
};

/** What one employee already has on one day. Minutes are Central wall-clock minutes from midnight. */
export type DayLoad = { jobs: Set<string>; busy: [number, number][]; stops: { number: number; point: Point }[] };

export type Proposal = {
  jobId: string; number: number; title: string; customer: string; location: string; urgent: boolean;
  site: Site; staffId: string; day: string; start: string; end: string; reason: string;
};
export type Unplaced = { jobId: string; number: number; title: string; reason: string };

export const SLOT_MINUTES = 120;
const DAY_START = 8 * 60;
const DAY_END = 18 * 60;
// Scoring is in "miles": a job waits for a later day only when that saves more driving than
// DAY_COST per day of delay. Starting a fresh area on a day costs as much as a 20-mile detour,
// and splitting a group of nearby jobs across days costs SPLIT_COST per job that won't fit.
const DAY_COST = 12;
const URGENT_DAY_COST = 1000;
const EMPTY_DAY = 20;
const SPLIT_COST = 15;
const LOAD_COST = 0.5;
/** Field jobs within this many miles of each other form one area group. */
const AREA_MILES = 15;

export const loadKey = (staffId: string, day: string) => `${staffId}|${day}`;
const clock = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

export function miles(a: Point, b: Point) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Monday–Friday days from `start` through `count` calendar days. */
export function workDays(start: string, count: number) {
  const days: string[] = [];
  for (let i = 0; i < count; i++) {
    const date = new Date(Date.parse(`${start}T12:00:00Z`) + i * 86400000);
    if (date.getUTCDay() % 6 !== 0) days.push(date.toISOString().slice(0, 10));
  }
  return days;
}

/** Field jobs chained together within AREA_MILES; shop jobs and jobs without a map point stand alone. */
function areaGroups(jobs: PlanJob[]) {
  const groups: PlanJob[][] = [];
  const mapped = jobs.filter(job => job.site === "field" && job.point);
  const seen = new Set<string>();
  for (const seed of mapped) {
    if (seen.has(seed.id)) continue;
    const group = [seed]; seen.add(seed.id);
    for (let i = 0; i < group.length; i++) {
      for (const other of mapped) {
        if (!seen.has(other.id) && miles(group[i].point!, other.point!) <= AREA_MILES) { group.push(other); seen.add(other.id); }
      }
    }
    groups.push(group);
  }
  for (const job of jobs) if (!seen.has(job.id)) groups.push([job]);
  return groups;
}

function freeSlot(busy: [number, number][]) {
  for (let start = DAY_START; start + SLOT_MINUTES <= DAY_END; start += 30) {
    if (!busy.some(([from, to]) => start < to && start + SLOT_MINUTES > from)) return start;
  }
  return null;
}

export function planAssignments(options: { jobs: PlanJob[]; staff: string[]; days: string[]; limit: number; loads: Map<string, DayLoad> }) {
  const { staff, days, limit, loads } = options;
  const load = (staffId: string, day: string) => {
    const key = loadKey(staffId, day);
    if (!loads.has(key)) loads.set(key, { jobs: new Set(), busy: [], stops: [] });
    return loads.get(key)!;
  };
  const byPriority = (a: PlanJob, b: PlanJob) => Number(b.urgent) - Number(a.urgent) || a.createdAt.localeCompare(b.createdAt);
  // Queue whole area groups together (most urgent/oldest group first) so nearby jobs land on the same day.
  const groups = areaGroups(options.jobs).map(group => group.sort(byPriority)).sort((a, b) => byPriority(a[0], b[0]));
  const groupOf = new Map(groups.flatMap(group => group.map(job => [job.id, group] as const)));
  const queue = groups.flat();
  const placed = new Set<string>();
  const proposals: Proposal[] = [];
  const unplaced: Unplaced[] = [];

  for (const job of queue) {
    // Jobs still waiting in this job's area group, including itself.
    const needed = Math.min(limit, groupOf.get(job.id)!.filter(other => !placed.has(other.id)).length);
    placed.add(job.id);
    let best: { score: number; staffId: string; day: string; slot: number | null; reason: string } | null = null;
    for (const [index, day] of days.entries()) {
      for (const staffId of staff) {
        const current = load(staffId, day);
        if (current.jobs.size >= limit) continue;
        const slot = job.site === "field" ? freeSlot(current.busy) : null;
        if (job.site === "field" && slot === null) continue;
        let travel = EMPTY_DAY, reason = job.urgent ? "Urgent: earliest open day" : "Earliest open day";
        if (job.site === "shop") reason = job.urgent ? "Urgent shop work: earliest open day" : "Shop work: earliest open day";
        else if (!job.point) reason = "No map location for this address: earliest open day";
        else {
          const near = current.stops.map(stop => ({ stop, distance: miles(job.point!, stop.point) })).sort((a, b) => a.distance - b.distance)[0];
          if (near && near.distance < EMPTY_DAY) { travel = near.distance; reason = `Near #${near.stop.number} (${Math.max(1, Math.round(near.distance))} mi) that day`; }
        }
        const split = Math.max(0, needed - (limit - current.jobs.size)) * SPLIT_COST;
        const score = index * (job.urgent ? URGENT_DAY_COST : DAY_COST) + (job.site === "field" ? travel : 0) + split + current.jobs.size * LOAD_COST;
        if (!best || score < best.score) best = { score, staffId, day, slot, reason };
      }
    }

    if (!best) { unplaced.push({ jobId: job.id, number: job.number, title: job.title, reason: `No employee has room in the ${days.length} work days searched.` }); continue; }
    const chosen = best;
    const target = load(chosen.staffId, chosen.day);
    target.jobs.add(job.id);
    if (chosen.slot !== null) {
      target.busy.push([chosen.slot, chosen.slot + SLOT_MINUTES]);
      if (job.point) target.stops.push({ number: job.number, point: job.point });
    }
    proposals.push({
      jobId: job.id, number: job.number, title: job.title, customer: job.customer, location: job.location, urgent: job.urgent,
      site: job.site, staffId: chosen.staffId, day: chosen.day,
      start: chosen.slot === null ? "" : clock(chosen.slot), end: chosen.slot === null ? "" : clock(chosen.slot + SLOT_MINUTES),
      reason: chosen.reason,
    });
  }
  return { proposals: proposals.sort((a, b) => a.day.localeCompare(b.day) || a.staffId.localeCompare(b.staffId) || a.start.localeCompare(b.start)), unplaced };
}
