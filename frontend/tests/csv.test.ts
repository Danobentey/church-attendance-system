import { test } from "node:test";
import assert from "node:assert/strict";
import { csvCell } from "../app/lib/csv";
import { CreateLoginableUserSchema } from "../app/lib/validation";

test("CSV cells quote commas, quotes, blanks, and line breaks without splitting fields", () => {
  assert.equal(csvCell('Name, "quoted"\nnext line'), '"Name, ""quoted""\nnext line"');
  assert.equal(csvCell(null), '""');
  assert.equal(csvCell(12), '"12"');
});

test("CSV cells neutralize formula text while preserving international phone numbers", () => {
  for (const value of ['=SUM(A1:A2)', '+SUM(A1:A2)', '-SUM(A1:A2)', '@SUM(A1:A2)', '\t=1+1', '\r=1+1']) {
    assert.equal(csvCell(value), `"'${value}"`);
  }
  assert.equal(csvCell('+234 801 234 5678'), '"+234 801 234 5678"');
});

test("zonal staff accounts require a zone while other staff roles can omit it", () => {
  const input = { firstName: "Test", lastName: "Staff", email: "staff@example.com", password: "test-password-123", phoneNumber: "08000000000", role: "zonal_leader" };
  assert.equal(CreateLoginableUserSchema.safeParse(input).success, false);
  assert.equal(CreateLoginableUserSchema.safeParse({ ...input, zoneId: "8d04b584-dc92-4d92-bbdb-d96a557a8664" }).success, true);
  assert.equal(CreateLoginableUserSchema.safeParse({ ...input, role: "admin" }).success, true);
});
