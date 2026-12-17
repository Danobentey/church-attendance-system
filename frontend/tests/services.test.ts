import { test } from "node:test";
import assert from "node:assert/strict";
import { churchDate, shiftDate, weekdayOf } from "../app/lib/church-date";
import { RecurringServiceSchema } from "../app/lib/validation";
import { resolveServiceId } from "../app/lib/service-selection";

test("Lagos calendar crosses midnight before UTC, including year boundaries", () => {
  assert.equal(churchDate(new Date("2026-12-12T22:59:59Z")), "2026-12-12");
  assert.equal(churchDate(new Date("2026-12-12T23:00:00Z")), "2026-12-13");
  assert.equal(churchDate(new Date("2026-12-31T23:15:00Z")), "2027-01-01");
  assert.equal(weekdayOf("2026-12-13"), 0);
  assert.equal(shiftDate("2027-01-01", -1), "2026-12-31");
});

test("schedules require a name, category, and one or more valid weekdays", () => {
  const valid = { name: " Bible Study ", category: "other", weekdays: [3, 0, 3], active: true };
  assert.deepEqual(RecurringServiceSchema.parse(valid), { ...valid, name: "Bible Study", weekdays: [0, 3], perZone: false });
  for (const input of [{ ...valid, name: " " }, { ...valid, weekdays: [] }, { ...valid, weekdays: [7] }, { ...valid, weekdays: [1.5] }, { ...valid, category: "unknown" }]) {
    assert.equal(RecurringServiceSchema.safeParse(input).success, false);
  }
});

test("service selection preserves a valid choice, discards yesterday's ID, and handles no services", () => {
  const options = [{ id: "first" }, { id: "preferred" }];
  assert.equal(resolveServiceId(options, "first", "preferred"), "first");
  assert.equal(resolveServiceId(options, "yesterday", "preferred"), "preferred");
  assert.equal(resolveServiceId(options, "", "deleted"), "first");
  assert.equal(resolveServiceId([], "yesterday", "preferred"), "");
});
