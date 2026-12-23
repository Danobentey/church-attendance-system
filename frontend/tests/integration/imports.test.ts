import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrateDatabase } from "../../../backend/src/db/migrate-database";
import { importMemberCsv, previewMemberCsv } from "../../app/lib/member-import-store";
import { MEMBER_CSV_HEADER, parseMemberCsv } from "../../app/lib/member-import";
import { csvCell } from "../../app/lib/csv";
import { churchDate } from "../../app/lib/church-date";
import { recordAttendanceForProfile } from "../../app/lib/attendance-store";
import * as schema from "../../app/lib/db/schema";

const url = new URL(process.env.DATABASE_URL!);
if (!["127.0.0.1", "localhost"].includes(url.hostname)) throw new Error("Import tests require a local database.");
const admin = postgres(url.toString(), { max: 1, onnotice: () => {} });
const databaseName = `church_import_${randomUUID().replaceAll("-", "")}`;
url.pathname = `/${databaseName}`;
const client = postgres(url.toString(), { max: 8, onnotice: () => {} });
const db = drizzle(client, { schema });
const profile = { id: randomUUID(), role: "admin", zoneId: null };
const csv = (rows: (string | null)[][]) => `${MEMBER_CSV_HEADER}\n${rows.map(row => row.map(csvCell).join(",")).join("\n")}\n`;
const source = csv(Array.from({ length: 332 }, (_, i) => {
  const first = i === 331 ? "Rosemary" : `Given ${i}`;
  const last = i === 331 ? "" : `Family${i}`;
  return [first, last, [first, last].filter(Boolean).join(" "), i < 82 ? (i === 1 ? "08000000000" : `080${String(i).padStart(8, "0")}`) : "", i < 67 ? `member${i}@example.com` : "", `Zone ${i % 19 + 1}`];
}));

before(async () => {
  await admin.unsafe(`create database ${databaseName}`);
  await client`create schema auth`;
  await client`create function auth.uid() returns uuid language sql as 'select null::uuid'`;
  await migrateDatabase(client, "../backend/drizzle");
  await client`insert into users (id, first_name, last_name, phone_number, role) values (${profile.id}, 'Import', 'Admin', '08000000000', 'admin')`;
});
after(async () => {
  await client.end();
  await admin.unsafe(`drop database if exists ${databaseName} with (force)`);
  await admin.end();
});

test("reviewing a 332-row file reports missing values/zones without writing anything", async () => {
  const preview = await previewMemberCsv(db, profile, source);
  assert.equal(preview.totalRows, 332); assert.equal(preview.validRows, 332);
  assert.equal(preview.withoutPhone, 250); assert.equal(preview.withoutEmail, 265); assert.equal(preview.singleNames, 1);
  assert.equal(preview.missingZones.length, 19);
  assert.equal((await client`select * from users where role = 'member'`).length, 0);
  assert.equal((await client`select * from zones`).length, 0);
});

test("all 332 members import with nullable missing values, 19 zones, and unique member IDs", async () => {
  const result = await importMemberCsv(db, profile, source, true);
  assert.equal(result.created, 332); assert.equal(result.skipped, 0); assert.deepEqual(result.errors, []);
  assert.equal(result.createdZones.length, 19);
  const rows = await client`select * from users where role = 'member'`;
  assert.equal(rows.length, 332);
  assert.equal(rows.filter(row => row.phone_number === null).length, 250);
  assert.equal(rows.filter(row => row.email === null).length, 265);
  assert.equal(rows.filter(row => row.last_name === null).length, 1);
  assert.equal(new Set(rows.map(row => row.zone_identifier)).size, 332);
  assert.ok(rows.every(row => row.full_name && row.zone_id));
  assert.equal(rows.filter(row => row.phone_number === '08000000000').length, 2, "shared phones do not merge different members");
  assert.equal((await client`select * from audit_log where action = 'member_created'`).length, 332);
});

test("re-imports preserve member IDs and skip existing records", async () => {
  const before = await client`select * from users where role = 'member' order by id`;
  const result = await importMemberCsv(db, profile, source, true);
  assert.equal(result.created, 0); assert.equal(result.skipped, 332); assert.deepEqual(result.errors, []);
  assert.deepEqual(result.createdZones, []);
  assert.deepEqual(await client`select * from users where role = 'member' order by id`, before);
});

test("zonal leaders cannot import, and secretariat cannot create missing zones", async () => {
  const input = csv([["Staff", "Zone", "Staff Zone", "", "", "Must not exist"]]);
  await assert.rejects(previewMemberCsv(db, { ...profile, role: "zonal_leader" }, input), /Only admin or secretariat/);
  await assert.rejects(importMemberCsv(db, { ...profile, role: "zonal_leader" }, input, true), /Only admin or secretariat/);
  await assert.rejects(importMemberCsv(db, { ...profile, role: "secretariat" }, input, true), /Only admins/);
  await assert.rejects(importMemberCsv(db, { ...profile, role: "secretariat" }, input), /zones that are not set up/);
  assert.equal((await client`select * from zones where name = 'Must not exist'`).length, 0);
  const allowed = await importMemberCsv(db, { ...profile, role: "secretariat" }, csv([["Allowed", "Staff", "Allowed Staff", "", "", " zone 1 "]]));
  assert.equal(allowed.created, 1);
});

test("invalid rows and conflicting emails are reported without hiding later valid rows", async () => {
  const input = csv([
    ["Invalid", "Email", "Invalid Email", "", "bad-email", "Zone 1"],
    ["Other", "Person", "Other Person", "", "MEMBER0@example.com", "Zone 1"],
    ["Valid", "Person", "Valid Person", "", "valid@example.com", "Zone 1"],
  ]);
  const result = await importMemberCsv(db, profile, input);
  assert.equal(result.created, 1); assert.equal(result.errors.length, 2);
  assert.match(result.errors[0], /^Row 2:/); assert.match(result.errors[1], /^Row 3:/);
});

test("a database failure rolls back members, new zones, and audits for the whole import", async () => {
  const [count] = await client`select count(*)::int as count from audit_log`;
  await client`alter table users add constraint import_test_failure check (first_name <> 'RollbackFailure')`;
  try {
    await assert.rejects(importMemberCsv(db, profile, csv([
      ["BeforeFailure", "", "BeforeFailure", "", "", "Rollback zone"],
      ["RollbackFailure", "", "RollbackFailure", "", "", "Rollback zone"],
    ]), true));
  } finally { await client`alter table users drop constraint import_test_failure`; }
  assert.equal((await client`select * from users where first_name = 'BeforeFailure'`).length, 0);
  assert.equal((await client`select * from zones where name = 'Rollback zone'`).length, 0);
  assert.equal((await client`select count(*)::int as count from audit_log`)[0].count, count.count);
});

test("simultaneous imports skip duplicates rather than racing on member IDs", async () => {
  const input = csv([["Concurrent", "Person", "Concurrent Person", "", "", "Concurrent zone"]]);
  const results = await Promise.all([importMemberCsv(db, profile, input, true), importMemberCsv(db, profile, input, true)]);
  assert.equal(results.reduce((n, row) => n + row.created, 0), 1);
  assert.equal(results.reduce((n, row) => n + row.skipped, 0), 1);
  assert.ok(results.every(row => row.errors.length === 0));
});

test("an imported single-name member with no contacts can be checked in", async () => {
  const [member] = await client`select * from users where full_name = 'Rosemary'`;
  const [event] = await client`insert into events (name, category, date) values ('Imported member check-in', 'other', ${churchDate()}) returning id`;
  assert.equal((await recordAttendanceForProfile(db, profile, event.id, { id: member.id, name: member.full_name, status: "Member" })).ok, true);
});

test("the supplied membership file imports all rows in a disposable database", { skip: !process.env.MEMBERS_IMPORT_TEST_CSV }, async () => {
  // Explicit opt-in reads the supplied file locally; personal data is never committed as a fixture.
  const text = await readFile(process.env.MEMBERS_IMPORT_TEST_CSV!, "utf8");
  const parsed = parseMemberCsv(text);
  assert.equal(parsed.totalRows, 332); assert.equal(parsed.members.length, 332); assert.deepEqual(parsed.errors, []);
  const result = await importMemberCsv(db, profile, text, true);
  assert.equal(result.created, 332); assert.deepEqual(result.errors, []);
  assert.equal(result.createdZones.length, 19);
  const again = await importMemberCsv(db, profile, text, true);
  assert.equal(again.created, 0); assert.equal(again.skipped, 332); assert.deepEqual(again.errors, []);
});
