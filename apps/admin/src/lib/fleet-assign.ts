// Fleet planner: turns New field jobs plus each employee's open weekdays into one Google Route
// Optimization request, then reads the solution back into proposals. Pure functions only (no I/O),
// so the request and the reading of results can be tested without calling Google.
//
// Each (employee, weekday) pair is one "vehicle" that leaves the shop and returns by the end of the
// workday. New jobs are optional stops ("shipments"). The solver picks the employee, day, arrival time
// and drive order together, minimising drive time plus a small cost per day a job waits. Existing field
// visits stay fixed on their employee's day so new work is routed around them.

export type Point = { lat: number; lng: number };

export type FleetVehicle = {
  staffId: string;
  day: string;
  /** Position of `day` in the planning range; later days cost more. */
  dayIndex: number;
  /** Workday window as ISO instants (e.g. 8:00 AM–6:00 PM Central). */
  start: string;
  end: string;
  /** New jobs this employee can still take that day (daily job limit minus jobs already booked). */
  capacity: number;
  /** Already-booked field visits that day, clipped to the workday. */
  fixed: { start: string; end: string; point: Point | null }[];
};

export type FleetJob = { id: string; point: Point; urgent: boolean; durationMinutes: number };

export type FleetPlacement = {
  jobId: string; staffId: string; day: string;
  /** Planned arrival (ISO). */
  start: string;
  stop: number; stops: number; driveMinutes: number; fromShop: boolean;
};

/** Cost units are "dollars of driving": one hour behind the wheel costs 60. */
export const FLEET_COSTS = {
  travelHour: 60,
  /** Using an employee on a day (roughly 30 minutes of driving), so one driver is preferred when the work fits. */
  vehicleUsed: 30,
  /** Each day a job waits; a job moves to a later day only to save more than ~20 minutes of driving. */
  dayDelay: 20,
  urgentDayDelay: 500,
  /** Not scheduling a job at all; far above any route cost so every job that fits is placed. */
  skip: 10_000,
  skipUrgent: 100_000,
  /** Dropping an existing booked visit; effectively never. */
  skipFixed: 1_000_000,
} as const;

const seconds = (minutes: number) => `${Math.round(minutes * 60)}s`;
const location = (point: Point) => ({ latitude: point.lat, longitude: point.lng });
const ms = (iso: string) => Date.parse(iso);

type ShipmentRef = { kind: "job"; index: number } | { kind: "fixed" };

export function buildFleetRequest(input: { depot: Point; vehicles: FleetVehicle[]; jobs: FleetJob[]; timeoutSeconds?: number }) {
  const { depot, jobs } = input;
  const vehicles = input.vehicles.filter(vehicle => vehicle.capacity > 0 && ms(vehicle.end) > ms(vehicle.start));
  const refs: ShipmentRef[] = [];
  const shipments: Record<string, unknown>[] = [];

  jobs.forEach((job, index) => {
    const costs = vehicles.flatMap((vehicle, v) => {
      const cost = vehicle.dayIndex * (job.urgent ? FLEET_COSTS.urgentDayDelay : FLEET_COSTS.dayDelay);
      return cost > 0 ? [{ v, cost }] : [];
    });
    refs.push({ kind: "job", index });
    shipments.push({
      label: `job:${job.id}`,
      deliveries: [{ arrivalLocation: location(job.point), duration: seconds(job.durationMinutes) }],
      loadDemands: { jobs: { amount: "1" } },
      penaltyCost: job.urgent ? FLEET_COSTS.skipUrgent : FLEET_COSTS.skip,
      ...(costs.length ? { costsPerVehicle: costs.map(c => c.cost), costsPerVehicleIndices: costs.map(c => c.v) } : {}),
    });
  });

  const breakRequests: Record<number, { earliestStartTime: string; latestStartTime: string; minDuration: string }[]> = {};
  vehicles.forEach((vehicle, v) => {
    for (const visit of vehicle.fixed) {
      const from = Math.max(ms(visit.start), ms(vehicle.start));
      const to = Math.min(ms(visit.end), ms(vehicle.end));
      if (to <= from) continue;
      const startTime = new Date(from).toISOString();
      if (visit.point) {
        // A booked visit with a map point: a stop pinned to this employee and time, so travel to it counts.
        refs.push({ kind: "fixed" });
        shipments.push({
          deliveries: [{ arrivalLocation: location(visit.point), duration: seconds((to - from) / 60000), timeWindows: [{ startTime, endTime: startTime }] }],
          allowedVehicleIndices: [v],
          penaltyCost: FLEET_COSTS.skipFixed,
        });
      } else {
        // No map point: block the time without a location.
        (breakRequests[v] ??= []).push({ earliestStartTime: startTime, latestStartTime: startTime, minDuration: seconds((to - from) / 60000) });
      }
    }
  });

  const body = {
    timeout: `${input.timeoutSeconds ?? 20}s`,
    considerRoadTraffic: false,
    model: {
      globalStartTime: new Date(Math.min(...vehicles.map(vehicle => ms(vehicle.start)))).toISOString(),
      globalEndTime: new Date(Math.max(...vehicles.map(vehicle => ms(vehicle.end)))).toISOString(),
      shipments,
      vehicles: vehicles.map((vehicle, v) => ({
        label: `${vehicle.staffId}|${vehicle.day}`,
        startLocation: location(depot),
        endLocation: location(depot),
        startTimeWindows: [{ startTime: vehicle.start, endTime: vehicle.end }],
        endTimeWindows: [{ startTime: vehicle.start, endTime: vehicle.end }],
        costPerTraveledHour: FLEET_COSTS.travelHour,
        fixedCost: FLEET_COSTS.vehicleUsed,
        loadLimits: { jobs: { maxLoad: String(vehicle.capacity) } },
        ...(breakRequests[v] ? { breakRule: { breakRequests: breakRequests[v] } } : {}),
      })),
    },
  };
  return { body, refs, vehicles };
}

type FleetResponse = {
  routes?: {
    vehicleIndex?: number;
    visits?: { shipmentIndex?: number; startTime?: string }[];
    transitions?: { travelDuration?: string }[];
  }[];
};

/** Reads the solver's routes back into one placement per scheduled New job. Jobs not placed are returned as `skipped`. */
export function readFleetSolution(response: FleetResponse, built: ReturnType<typeof buildFleetRequest>, jobs: FleetJob[]) {
  const placements: FleetPlacement[] = [];
  const placed = new Set<string>();
  for (const route of response.routes ?? []) {
    const vehicle = built.vehicles[route.vehicleIndex ?? 0];
    const visits = route.visits ?? [];
    if (!vehicle || !visits.length) continue;
    const newStops = visits.flatMap((visit, position) => {
      const ref = built.refs[visit.shipmentIndex ?? 0];
      return ref?.kind === "job" && visit.startTime ? [{ job: jobs[ref.index], visit, position }] : [];
    });
    newStops.forEach(({ job, visit, position }) => {
      if (!job || placed.has(job.id)) throw new Error("Invalid fleet routing result");
      placed.add(job.id);
      const drive = Number.parseFloat(route.transitions?.[position]?.travelDuration ?? "0");
      placements.push({
        jobId: job.id, staffId: vehicle.staffId, day: vehicle.day, start: visit.startTime!,
        stop: position + 1, stops: visits.length, driveMinutes: Math.round((Number.isFinite(drive) ? drive : 0) / 60),
        fromShop: position === 0,
      });
    });
  }
  return { placements, skipped: jobs.filter(job => !placed.has(job.id)).map(job => job.id) };
}
