import { after, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, writeFile, copyFile, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { migrateDatabase } from "../../../backend/src/db/migrate-database";
import { prepareLegacyAttendance } from "../../../backend/src/db/prepare-legacy-attendance";

const url = new URL(process.env.DATABASE_URL!);
if (!["127.0.0.1", "localhost"].includes(url.hostname)) throw new Error("Migration tests require a local database.");
const admin = postgres(url.toString(), { max: 1, onnotice: () => {} });
const migrationsFolder = resolve("../backend/drizzle");
after(() => admin.end());

async function withDatabase(run: (client: postgres.Sql) => Promise<void>) {
  const name = `church_upgrade_${randomUUID().replaceAll("-", "")}`;
  await admin.unsafe(`create database ${name}`);
  const databaseUrl = new URL(url);
  databaseUrl.pathname = `/${name}`;
  const client = postgres(databaseUrl.toString(), { max: 1, onnotice: () => {} });
  try {
    await client`create schema auth`;
    await client`create function auth.uid() returns uuid language sql as 'select null::uuid'`;
    await run(client);
  } finally {
    await client.end();
    await admin.unsafe(`drop database ${name} with (force)`);
  }
}

async function migrateThrough(client: postgres.Sql, index: number) {
  const folder = await mkdtemp(join(tmpdir(), "church-migration-prefix-"));
  try {
    await mkdir(join(folder, "meta"));
    const journal = JSON.parse(await readFile(join(migrationsFolder, "meta/_journal.json"), "utf8"));
    journal.entries = journal.entries.filter((entry: { idx: number }) => entry.idx <= index);
    await writeFile(join(folder, "meta/_journal.json"), JSON.stringify(journal));
    for (const entry of journal.entries) await copyFile(join(migrationsFolder, `${entry.tag}.sql`), join(folder, `${entry.tag}.sql`));
    await migrate(drizzle(client), { migrationsFolder: folder });
  } finally { await rm(folder, { recursive: true, force: true }); }
}

async function fixture(client: postgres.Sql, linked: boolean) {
  const [zone] = await client`insert into zones (name, abbreviation) values ('Upgrade zone', 'UPG') returning id`;
  const recorder = randomUUID(), member = randomUUID(), other = randomUUID();
  for (const [id, role, first] of [[recorder, "admin", "Recorder"], [member, "member", "Member"], [other, "member", "Other"]]) {
    await client`insert into users (id, first_name, last_name, phone_number, role, zone_id)
      values (${id}, ${first}, 'Fixture', '08000000000', ${role}, ${zone.id})`;
  }
  const [guest] = await client`insert into guests (first_name, last_name) values ('Guest', 'Fixture') returning id`;
  const first = randomUUID(), second = randomUUID();
  let scheduleId: string | null = null;
  if (linked) {
    const [schedule] = await client`insert into recurring_services (name, weekdays) values ('Merge fixture service', ARRAY[0]) returning id`;
    scheduleId = schedule.id;
  }
  for (const [id, created] of [[first, '2020-01-05T08:00:00Z'], [second, '2020-01-05T08:01:00Z']]) {
    await client`insert into events (id, name, date, category, created_at)
      values (${id}, 'Merge fixture service', '2020-01-05', 'church_service', ${created})`;
  }
  if (linked) await client`update events set recurring_service_id = ${scheduleId} where id = ${second}`;
  const checkins = [
    { id: randomUUID(), event: first, user: member, guest: null, time: '2020-01-05T09:00:00Z' },
    { id: randomUUID(), event: second, user: member, guest: null, time: '2020-01-05T09:01:00Z' },
    { id: randomUUID(), event: second, user: other, guest: null, time: '2020-01-05T09:02:00Z' },
    { id: randomUUID(), event: first, user: null, guest: guest.id, time: '2020-01-05T09:03:00Z' },
    { id: randomUUID(), event: second, user: null, guest: guest.id, time: '2020-01-05T09:05:00Z' },
  ];
  if (!linked) checkins.push({ id: randomUUID(), event: first, user: null, guest: guest.id, time: '2020-01-05T09:04:00Z' });
  for (const a of checkins) await client`insert into attendance (id, event_id, user_id, guest_id, zone_id, recorded_by, timestamp)
    values (${a.id}, ${a.event}, ${a.user}, ${a.guest}, ${zone.id}, ${recorder}, ${a.time})`;
  const originalAttendance = await client`select id, to_jsonb(a) as data from attendance a`;
  const originalEvents = await client`select id, to_jsonb(e) as data from events e`;
  return { first, second, member, other, guest: guest.id, scheduleId, originalAttendance, originalEvents };
}

async function assertUpgrade(client: postgres.Sql, data: Awaited<ReturnType<typeof fixture>>, canonical: string) {
  const events = await client`select * from events where name = 'Merge fixture service'`;
  assert.equal(events.length, 1);
  assert.equal(events[0].id, canonical);
  if (data.scheduleId) assert.equal(events[0].recurring_service_id, data.scheduleId);
  const attendance = await client`select id, event_id, user_id, guest_id, to_jsonb(a) as data from attendance a`;
  assert.equal(attendance.length, 3);
  assert.ok(attendance.every(a => a.event_id === canonical));
  assert.equal(attendance.find(a => a.user_id === data.member)?.id, data.originalAttendance.find(a => a.data.user_id === data.member && a.data.event_id === data.first)?.id, "earliest check-in survives");
  const archive = await client`select * from service_history_archive`;
  for (const original of data.originalAttendance) {
    const archived = archive.find(a => a.source_table === 'attendance' && a.source_id === original.id);
    const live = attendance.find(a => a.id === original.id);
    assert.ok(archived || live, "every original attendance ID survives live or archived");
    if (archived) assert.deepEqual(archived.row_data, original.data, "archived original values are recoverable exactly");
    else {
      const { home_zone_id, ...originalFields } = live!.data;
      assert.equal(home_zone_id, original.data.user_id ? original.data.zone_id : null, "new home-zone snapshot is backfilled without changing recording zone");
      assert.deepEqual(originalFields, original.data, "all original live values are unchanged");
    }
  }
  for (const original of data.originalEvents.filter(e => e.id !== canonical)) {
    assert.deepEqual(archive.find(a => a.source_table === 'events' && a.source_id === original.id)?.row_data,
      { ...original.data, recurring_service_id: original.data.recurring_service_id ?? null });
  }
  await client.begin(async transaction => {
    const tx = transaction as unknown as postgres.Sql;
    await tx`grant select on public.service_history_archive to authenticated`;
    await tx`set local role authenticated`;
    assert.equal((await tx`select * from public.service_history_archive`).length, 0, "RLS keeps original history private even if SELECT is granted");
  });
  await assert.rejects(client`insert into events (name, date, category) values ('Merge fixture service', '2020-01-05', 'other')`, { code: '23505' });
  const [guard] = await client`select to_regclass('public.legacy_guest_uniqueness_guard') as name`;
  assert.equal(guard.name, null);
  const count = archive.length;
  await migrateDatabase(client, migrationsFolder);
  assert.equal((await client`select * from service_history_archive`).length, count, "upgrade is repeatable");
}

test("fresh databases install the reconciled constraints, archive, and RLS once", () => withDatabase(async client => {
  await migrateDatabase(client, migrationsFolder);
  await migrateDatabase(client, migrationsFolder);
  assert.equal((await client`select * from recurring_services`).length, 4);
  const journal = JSON.parse(await readFile(join(migrationsFolder, "meta/_journal.json"), "utf8"));
  assert.equal((await client`select * from drizzle.__drizzle_migrations`).length, journal.entries.length);
  const protectedTables = await client`select relname, relrowsecurity from pg_class
    where oid in ('public.audit_log'::regclass, 'public.church_config'::regclass, 'public.service_history_archive'::regclass)`;
  assert.ok(protectedTables.every(r => r.relrowsecurity));
  const constraints = await client`select conname from pg_constraint where conrelid = 'public.attendance'::regclass and conname = 'unique_event_guest'`;
  assert.equal(constraints.length, 1);
}));

test("legacy databases archive duplicate guests before immutable migration 0007, then merge services", () => withDatabase(async client => {
  await migrateThrough(client, 6);
  const data = await fixture(client, false);
  await prepareLegacyAttendance(client);
  await assert.rejects(client`insert into attendance (event_id, guest_id, zone_id, recorded_by)
    select event_id, guest_id, zone_id, recorded_by from attendance where guest_id is not null limit 1`, { code: '23505' });
  await migrateDatabase(client, migrationsFolder);
  await assertUpgrade(client, data, data.first);
}));

test("databases already at local migration 0008 preserve linked service IDs and all attendance history", () => withDatabase(async client => {
  await migrateThrough(client, 8);
  const data = await fixture(client, true);
  await migrateDatabase(client, migrationsFolder);
  await assertUpgrade(client, data, data.second);
}));

test("databases that trialled the original PR still receive the newer integration migration", () => withDatabase(async client => {
  await migrateThrough(client, 6);
  await client`create unique index unique_event_guest on attendance (event_id, guest_id) where guest_id is not null`;
  await client`create unique index unique_event_name_date on events (name, date)`;
  await client`insert into drizzle.__drizzle_migrations (hash, created_at) values ('original-pr-history', 1796222771970)`;
  await migrateDatabase(client, migrationsFolder);
  assert.equal((await client`select * from recurring_services`).length, 4);
  const [migration] = await client`select max(created_at) as latest from drizzle.__drizzle_migrations`;
  assert.ok(Number(migration.latest) > 1797118423234);
  const [constraint] = await client`select count(*)::int as count from pg_constraint where conrelid = 'public.attendance'::regclass and conname = 'unique_event_guest'`;
  assert.equal(constraint.count, 1);
}));

test("ambiguous legacy person references stop the upgrade without modifying history", () => withDatabase(async client => {
  await migrateThrough(client, 6);
  const data = await fixture(client, false);
  await client`update attendance set guest_id = ${data.guest} where user_id = ${data.other}`;
  const before = await client`select * from attendance order by id`;
  await assert.rejects(migrateDatabase(client, migrationsFolder), /both\/neither person IDs require review/);
  assert.deepEqual(await client`select * from attendance order by id`, before);
  assert.equal((await client`select to_regclass('public.service_history_archive') as archive`)[0].archive, null);
}));
