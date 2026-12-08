import assert from "node:assert/strict";
import { it } from "vitest";
import { parseCentral, centralInput, validDay, weekStart, shiftDay } from "./scheduling";

it("handles Central time, DST, invalid dates and calendar boundaries", () => {
  assert.equal(parseCentral("2026-01-12T09:00"),"2026-01-12T15:00:00.000Z");
  assert.equal(parseCentral("2026-07-12T09:00"),"2026-07-12T14:00:00.000Z");
  assert.equal(parseCentral("2026-11-01T01:30"),"2026-11-01T06:30:00.000Z"); // Earlier occurrence of repeated fall hour.
  assert.throws(()=>parseCentral("2026-03-08T02:30"),/daylight saving/);
  assert.throws(()=>parseCentral("2026-02-30T09:00"));
  assert.throws(()=>parseCentral("2026-01-12T25:00"));
  assert.equal(centralInput("2026-07-12T14:00:00Z"),"2026-07-12T09:00");
  assert.equal(validDay("2024-02-29"),true);
  assert.equal(validDay("2026-02-29"),false);
  assert.equal(weekStart("2026-11-03"),"2026-11-02");
  assert.equal(shiftDay("2026-12-31",1),"2027-01-01");
});
