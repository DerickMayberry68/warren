import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";

const source = fs.readFileSync(new URL("../apps/admin/src/lib/fleet-assign.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { buildFleetRequest, readFleetSolution, FLEET_COSTS } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`);

const depot = { lat: 36.11, lng: -93.74 };
const day = (d, h) => new Date(Date.UTC(2026, 11, Number(d), h + 6)).toISOString(); // Central = UTC-6 in December
const vehicles = [
  { staffId: "full", day: "2026-12-07", dayIndex: 0, start: day("07", 8), end: day("07", 18), capacity: 0, fixed: [] },
  { staffId: "a", day: "2026-12-07", dayIndex: 0, start: day("07", 8), end: day("07", 18), capacity: 2,
    fixed: [{ start: day("07", 9), end: day("07", 10), point: { lat: 36.2, lng: -93.6 } }, { start: day("07", 13), end: day("07", 14), point: null }] },
  { staffId: "a", day: "2026-12-08", dayIndex: 1, start: day("08", 8), end: day("08", 18), capacity: 4, fixed: [] },
];
const jobs = [
  { id: "j1", point: { lat: 36.3, lng: -93.5 }, urgent: false, durationMinutes: 120 },
  { id: "j2", point: { lat: 36.0, lng: -93.9 }, urgent: true, durationMinutes: 120 },
  { id: "j3", point: { lat: 35.9, lng: -94.0 }, urgent: false, durationMinutes: 120 },
];

const built = buildFleetRequest({ depot, vehicles, jobs });
const { model } = built.body;

// Full days are dropped; the remaining vehicles keep their order.
assert.deepEqual(built.vehicles.map(v => `${v.staffId}|${v.day}`), ["a|2026-12-07", "a|2026-12-08"]);
assert.equal(model.vehicles.length, 2);
assert.equal(model.vehicles[0].loadLimits.jobs.maxLoad, "2");
assert.equal(model.vehicles[0].fixedCost, FLEET_COSTS.vehicleUsed);
assert.deepEqual(model.vehicles[0].startLocation, { latitude: 36.11, longitude: -93.74 });

// New jobs: optional, one unit of the daily limit, and a cost for the later day only (urgent costs more).
assert.equal(model.shipments[0].penaltyCost, FLEET_COSTS.skip);
assert.equal(model.shipments[1].penaltyCost, FLEET_COSTS.skipUrgent);
assert.deepEqual(model.shipments[0].loadDemands, { jobs: { amount: "1" } });
assert.deepEqual(model.shipments[0].costsPerVehicleIndices, [1]);
assert.deepEqual(model.shipments[0].costsPerVehicle, [FLEET_COSTS.dayDelay]);
assert.deepEqual(model.shipments[1].costsPerVehicle, [FLEET_COSTS.urgentDayDelay]);
assert.equal(model.shipments[0].deliveries[0].duration, "7200s");

// A booked visit with a map point is pinned to its employee and time; one without a point blocks time as a break.
const fixedStop = model.shipments[3];
assert.deepEqual(fixedStop.allowedVehicleIndices, [0]);
assert.deepEqual(fixedStop.deliveries[0].timeWindows, [{ startTime: day("07", 9), endTime: day("07", 9) }]);
assert.equal(fixedStop.deliveries[0].duration, "3600s");
assert.deepEqual(model.vehicles[0].breakRule.breakRequests, [{ earliestStartTime: day("07", 13), latestStartTime: day("07", 13), minDuration: "3600s" }]);
assert.equal(model.globalStartTime, day("07", 8));
assert.equal(model.globalEndTime, day("08", 18));

// Reading results: Google omits zero-valued indices (vehicle 0, shipment 0).
const response = { routes: [
  { visits: [{ startTime: day("07", 8) }, { shipmentIndex: 3, startTime: day("07", 9) }, { shipmentIndex: 1, startTime: day("07", 11) }],
    transitions: [{ travelDuration: "1500s" }, { travelDuration: "600s" }, { travelDuration: "900s" }, { travelDuration: "1200s" }] },
  { vehicleIndex: 1 },
] };
const { placements, skipped } = readFleetSolution(response, built, jobs);
assert.deepEqual(skipped, ["j3"]);
assert.deepEqual(placements.map(p => [p.jobId, p.staffId, p.day, p.stop, p.stops, p.driveMinutes, p.fromShop]),
  [["j1", "a", "2026-12-07", 1, 3, 25, true], ["j2", "a", "2026-12-07", 3, 3, 15, false]]);
assert.throws(() => readFleetSolution({ routes: [response.routes[0], response.routes[0]] }, built, jobs), /Invalid fleet routing result/);

console.log("PASS: fleet request (capacity, day costs, urgent, pinned visits, breaks) and solution reading (omitted indices, skipped jobs, duplicates).");
