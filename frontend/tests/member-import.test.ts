import { test } from "node:test";
import assert from "node:assert/strict";
import { MEMBER_CSV_HEADER, parseMemberCsv, readCsvRecords, normalizedZone } from "../app/lib/member-import";
import { personName } from "../app/lib/person-name";

test("the six-column member format accepts missing contacts and a single-part name", () => {
  const result = parseMemberCsv(`\uFEFF${MEMBER_CSV_HEADER}\r\nRosemary,,Rosemary,,,Barracks\r\nAndrew,Osarobo,Andrew Osarobo,08024544573,andrew@example.com,Agege\r\n`);
  assert.equal(result.totalRows, 2);
  assert.deepEqual(result.errors, []);
  assert.equal(result.members[0].firstName, "Rosemary");
  assert.equal(result.members[0].lastName, "");
  assert.equal(result.members[0].phoneNumber, "");
  assert.equal(result.members[1].phoneNumber, "08024544573", "leading zero is retained");
});

test("CSV records preserve commas, escaped quotes, CRLF and quoted newlines", () => {
  const result = readCsvRecords('name,note\r\n"Ada, Jane","One ""quoted""\r\nsecond line"\r\nNext,ok');
  assert.deepEqual(result, [
    { line: 1, cells: ["name", "note"] },
    { line: 2, cells: ["Ada, Jane", 'One "quoted"\nsecond line'] },
    { line: 4, cells: ["Next", "ok"] },
  ]);
});

test("malformed CSV fails before import; invalid rows keep precise physical line numbers", () => {
  assert.throws(() => parseMemberCsv('first_name,zone_name\n"Unclosed,Agege'), /not closed/);
  assert.throws(() => readCsvRecords('first_name,zone_name\n"Ada"bad,Agege'), /closing quote/);
  assert.throws(() => parseMemberCsv('first_name,first_name,zone_name\nAda,Ada,Agege'), /duplicate column/);
  const result = parseMemberCsv(`${MEMBER_CSV_HEADER}\nAda,Jane,Ada Jane,invalid,not-an-email,Agege\nRosemary,,Rosemary,,,Agege\nBroken,columns\n`);
  assert.equal(result.members.length, 1);
  assert.match(result.errors[0], /^Row 2:/);
  assert.match(result.errors[1], /^Row 4:/);
});

test("legacy five-column files and full-name-only files remain usable", () => {
  const legacy = parseMemberCsv('first_name,last_name,phone_number,email,zone_name\nAda,Jane,,,Agege');
  assert.equal(legacy.members[0].fullName, "Ada Jane");
  const names = parseMemberCsv('full_name,zone_name\nOlatunji Thomas Ayo-Ola,Agege\nRosemary,Barracks');
  assert.equal(names.members[0].firstName, "Olatunji Thomas");
  assert.equal(names.members[0].lastName, "Ayo-Ola");
  assert.equal(names.members[1].lastName, "");
});

test("zone normalization handles case and cosmetic spacing without guessing different zones", () => {
  assert.equal(normalizedZone(" Abule-Egba / Alagbado "), normalizedZone("abule-egba/alagbado"));
  assert.notEqual(normalizedZone("Magodo"), normalizedZone("Ojodu"));
  assert.equal(personName("Rosemary", null), "Rosemary");
  assert.equal(personName("Ada", "Jane", "Ada Jane Original"), "Ada Jane Original");
});

test("oversized files are rejected before row parsing", () => {
  assert.throws(() => parseMemberCsv("x".repeat(500 * 1024 + 1)), /too large/);
});
