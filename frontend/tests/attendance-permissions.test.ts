import { test } from "node:test";
import assert from "node:assert/strict";
import { canRecordAttendanceOnDate } from "../app/lib/attendance-permissions";
import { churchDate, churchWeekStart } from "../app/lib/church-date";

test("admins can record Sunday through today; other staff can only record today", () => {
  const today = "2026-12-17";
  for (const date of ["2026-12-13", "2026-12-14", today]) {
    assert.equal(canRecordAttendanceOnDate("admin", date, today), true);
    for (const role of ["secretariat", "zonal_leader"]) {
      assert.equal(canRecordAttendanceOnDate(role, date, today), date === today);
    }
  }
  for (const role of ["admin", "secretariat", "zonal_leader", "member", "superadmin"]) {
    assert.equal(canRecordAttendanceOnDate(role, "2026-12-12", today), false);
    assert.equal(canRecordAttendanceOnDate(role, "2026-12-18", today), false);
  }
  assert.equal(canRecordAttendanceOnDate("member", today, today), false);
});

test("Sunday rollover closes last week and week boundaries cross years", () => {
  assert.equal(churchWeekStart("2026-12-19"), "2026-12-13");
  assert.equal(churchWeekStart("2026-12-20"), "2026-12-20");
  assert.equal(canRecordAttendanceOnDate("admin", "2026-12-19", "2026-12-20"), false);
  assert.equal(churchWeekStart("2027-01-01"), "2026-12-27");
  const lagosSunday = churchDate(new Date("2026-12-19T23:00:00Z"));
  assert.equal(lagosSunday, "2026-12-20");
  assert.equal(canRecordAttendanceOnDate("admin", "2026-12-19", lagosSunday), false);
});
