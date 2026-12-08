import { describe, expect, it } from "vitest";
import { planAssignments, workDays, type PlanJob, type DayLoad } from "./auto-assign";

const job = (id: string, overrides: Partial<PlanJob> = {}): PlanJob => ({
  id, number: Number(id), title: `Job ${id}`, customer: "Customer", location: "Shop",
  urgent: false, createdAt: "2026-12-01", site: "field", point: null, ...overrides,
});
const days = ["2026-12-07", "2026-12-08"];

describe("assignment planning", () => {
  it("skips weekends across a year boundary", () => {
    expect(workDays("2026-12-31", 5)).toEqual(["2026-12-31", "2027-01-01", "2027-01-04"]);
  });
  it("prioritizes urgent jobs and respects daily capacity", () => {
    const result = planAssignments({ jobs: [job("1"), job("2", { urgent: true }), job("3")], staff: ["a"], days, limit: 1, loads: new Map() });
    expect(result.proposals.map(p => [p.jobId, p.day])).toEqual([["2", days[0]], ["1", days[1]]]);
    expect(result.unplaced.map(p => p.jobId)).toEqual(["3"]);
  });
  it("places field work after existing appointments without overlapping", () => {
    const loads = new Map<string, DayLoad>([[`a|${days[0]}`, { jobs: new Set(["existing"]), busy: [[480, 660]], stops: [] }]]);
    const { proposals } = planAssignments({ jobs: [job("1")], staff: ["a"], days: [days[0]], limit: 3, loads });
    expect(proposals[0]).toMatchObject({ start: "11:00", end: "13:00" });
  });
  it("leaves field jobs unplaced when the day is fully booked", () => {
    const loads = new Map<string, DayLoad>([[`a|${days[0]}`, { jobs: new Set(["existing"]), busy: [[480, 1080]], stops: [] }]]);
    const result = planAssignments({ jobs: [job("1")], staff: ["a"], days: [days[0]], limit: 5, loads });
    expect(result.proposals).toEqual([]);
    expect(result.unplaced).toHaveLength(1);
  });
  it("counts shop work toward capacity without reserving a field time slot", () => {
    const result = planAssignments({ jobs: [job("1", { site: "shop" }), job("2")], staff: ["a"], days: [days[0]], limit: 1, loads: new Map() });
    expect(result.proposals[0]).toMatchObject({ jobId: "1", start: "", end: "" });
    expect(result.unplaced.map(p => p.jobId)).toEqual(["2"]);
  });
  it("reports jobs unplaced when no staff are available", () => {
    const result = planAssignments({ jobs: [job("1")], staff: [], days, limit: 3, loads: new Map() });
    expect(result.proposals).toEqual([]);
    expect(result.unplaced).toHaveLength(1);
  });
});
