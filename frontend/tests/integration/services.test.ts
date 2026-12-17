import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { eq, and } from "drizzle-orm";
import * as schema from "../../app/lib/db/schema";
import { ensureServicesForDate } from "../../app/lib/service-store";
import { recordTabletAttendanceForProfile } from "../../app/lib/tablet-attendance-store";
import { recordAttendanceForProfile } from "../../app/lib/attendance-store";
import { churchDate, churchWeekStart, shiftDate, weekdayOf } from "../../app/lib/church-date";
import { initializeServices } from "../../../backend/src/db/initialize-services";
import { migrateDatabase } from "../../../backend/src/db/migrate-database";

const url = new URL(process.env.DATABASE_URL!);
if (!["127.0.0.1", "localhost"].includes(url.hostname)) throw new Error("Integration tests require a local database.");
const admin = postgres(url.toString(), { max: 1, onnotice: () => {} });
const databaseName = `church_services_test_${Date.now()}`;
url.pathname = `/${databaseName}`;
const client = postgres(url.toString(), { max: 10, onnotice: () => {} });
const db = drizzle(client, { schema });
const { events, recurringServices, users, zones, guests, attendance, churchConfig } = schema;
const today = churchDate();
const recorderId = randomUUID();
let zoneId: string, otherZoneId: string, memberId: string, guestId: string, serviceId: string;
const scheduleName = "Integration service";

before(async () => {
  await admin.unsafe(`create database ${databaseName}`);
  // Policies depend on Supabase's auth.uid(); no external authentication data is needed here.
  await client`create schema auth`;
  await client`create function auth.uid() returns uuid language sql as 'select null::uuid'`;
  await migrateDatabase(client, "../backend/drizzle");
  await initializeServices(client);
  await initializeServices(client);
  assert.equal((await db.select().from(recurringServices)).length, 4, "upgrade is idempotent");
  await db.update(recurringServices).set({ active: false });
  [{ id: zoneId }] = await db.insert(zones).values({ name: "Test zone", abbreviation: "TZ" }).returning();
  [{ id: otherZoneId }] = await db.insert(zones).values({ name: "Other zone", abbreviation: "OT" }).returning();
  await db.insert(users).values({ id: recorderId, firstName: "Test", lastName: "Admin", phoneNumber: "08000000000", role: "admin", zoneId });
  memberId = randomUUID();
  await db.insert(users).values({ id: memberId, firstName: "Test", lastName: "Member", phoneNumber: "08000000001", role: "member", zoneId });
  [{ id: guestId }] = await db.insert(guests).values({ firstName: "Test", lastName: "Guest" }).returning();
  [{ id: serviceId }] = await db.insert(recurringServices).values({ name: scheduleName, weekdays: [weekdayOf(today)], category: "other" }).returning();
});

after(async () => {
  await client.end();
  await admin.unsafe(`drop database if exists ${databaseName} with (force)`);
  await admin.end();
});

test("concurrent generation creates one occurrence and keeps its category and schedule link", async () => {
  await Promise.all(Array.from({ length: 6 }, () => ensureServicesForDate(db, today)));
  const rows = await db.select().from(events).where(eq(events.recurringServiceId, serviceId));
  assert.equal(rows.length, 1); assert.equal(rows[0].category, "other"); assert.equal(rows[0].date, today);
});

test("weekday filtering excludes non-matching schedules and adds new schedules even when services exist", async () => {
  const [off] = await db.insert(recurringServices).values({ name: "Off-day service", weekdays: [(weekdayOf(today) + 1) % 7] }).returning();
  const [added] = await db.insert(recurringServices).values({ name: "Late addition", weekdays: [weekdayOf(today)] }).returning();
  await db.insert(events).values({ name: "One-off", date: today, category: "seminar" });
  await ensureServicesForDate(db, today);
  assert.equal((await db.select().from(events).where(eq(events.recurringServiceId, off.id))).length, 0);
  assert.equal((await db.select().from(events).where(eq(events.recurringServiceId, added.id))).length, 1);
});

test("existing same-name services are adopted without changing IDs or historical names", async () => {
  const [schedule] = await db.insert(recurringServices).values({ name: "Legacy service", weekdays: [0,1,2,3,4,5,6] }).returning();
  const [legacy] = await db.insert(events).values({ name: "Legacy service", date: "2099-01-01", category: "lecture" }).returning();
  await ensureServicesForDate(db, "2099-01-01");
  const [linked] = await db.select().from(events).where(eq(events.id, legacy.id));
  assert.equal(linked.recurringServiceId, schedule.id); assert.equal(linked.category, "lecture");
  await db.update(recurringServices).set({ name: "Renamed service" }).where(eq(recurringServices.id, schedule.id));
  await ensureServicesForDate(db, "2099-01-01");
  assert.equal((await db.select().from(events).where(and(eq(events.recurringServiceId, schedule.id), eq(events.date, "2099-01-01")))).length, 1);
  assert.equal((await db.select().from(events).where(eq(events.id, legacy.id)))[0].name, "Legacy service");
});

test("pausing stops new occurrences while preserving existing records; resuming fills missing occurrences", async () => {
  const before = (await db.select().from(events).where(eq(events.recurringServiceId, serviceId))).length;
  await db.update(recurringServices).set({ active: false }).where(eq(recurringServices.id, serviceId));
  await ensureServicesForDate(db, "2099-01-04");
  assert.equal((await db.select().from(events).where(eq(events.recurringServiceId, serviceId))).length, before);
  await db.update(recurringServices).set({ active: true, weekdays: [0,1,2,3,4,5,6] }).where(eq(recurringServices.id, serviceId));
  await ensureServicesForDate(db, "2099-01-04");
  assert.equal((await db.select().from(events).where(eq(events.recurringServiceId, serviceId))).length, before + 1);
});

test("member and guest check-ins persist, link to the service, and reject concurrent duplicates", async () => {
  const [event] = await db.select().from(events).where(and(eq(events.recurringServiceId, serviceId), eq(events.date, today)));
  const profile = { id: recorderId, role: "admin", zoneId: null };
  const person = { id: memberId, status: "Member" as const, name: "Test", zoneId: otherZoneId };
  const attempts = await Promise.all([recordAttendanceForProfile(db, profile, event.id, person), recordAttendanceForProfile(db, profile, event.id, person)]);
  assert.equal(attempts.filter((r) => r.ok).length, 1);
  const [row] = await db.select().from(attendance).where(eq(attendance.userId, memberId));
  assert.equal(row.zoneId, zoneId, "member zone must come from DB, not browser");
  assert.equal(row.eventId, event.id); assert.equal(row.recordedBy, recorderId);
  const guest = { id: guestId, status: "Guest" as const, name: "Guest" };
  assert.equal((await recordAttendanceForProfile(db, profile, event.id, guest)).ok, false, "guest zone must be explicit");
  const guestsAttempts = await Promise.all([recordAttendanceForProfile(db, profile, event.id, guest, zoneId), recordAttendanceForProfile(db, profile, event.id, guest, zoneId)]);
  assert.equal(guestsAttempts.filter((r) => r.ok).length, 1);
  assert.equal((await db.select().from(attendance).where(eq(attendance.eventId, event.id))).length, 2);
});

test("check-ins reject invalid dates, IDs, roles, and out-of-zone submissions", async () => {
  const [event] = await db.select().from(events).where(eq(events.date, today)).limit(1);
  const leader = { id: recorderId, role: "zonal_leader", zoneId: otherZoneId };
  const member = { id: memberId, name: "Test", status: "Member" as const };
  assert.equal((await recordAttendanceForProfile(db, leader, event.id, member)).ok, false);
  assert.equal((await recordAttendanceForProfile(db, { ...leader, zoneId: null }, event.id, member)).ok, false);
  assert.equal((await recordAttendanceForProfile(db, { ...leader, role: "member" }, event.id, member)).ok, false);
  assert.equal((await recordAttendanceForProfile(db, leader, "bad-id", member)).ok, false);
  const [old] = await db.select().from(events).where(eq(events.date, "2099-01-01")).limit(1);
  assert.equal((await recordAttendanceForProfile(db, { ...leader, role: "admin" }, old.id, member)).ok, false);
});

test("database constraints enforce person XOR, guest uniqueness, and schedule names", async () => {
  const [event] = await db.select().from(events).where(eq(events.date, today)).limit(1);
  await assert.rejects(db.insert(attendance).values({ eventId: event.id, zoneId, recordedBy: recorderId }));
  await assert.rejects(db.insert(attendance).values({ eventId: event.id, zoneId, recordedBy: recorderId, userId: memberId, guestId }));
  await assert.rejects(db.insert(recurringServices).values({ name: ` ${scheduleName.toUpperCase()} `, weekdays: [0] }));
  await assert.rejects(db.insert(recurringServices).values({ name: "Invalid days", weekdays: [] }));
});

test("legacy daily names and defaults upgrade once and retain event-attendance links", async () => {
  await db.update(churchConfig).set({ servicesInitialized: false, recurringServiceNames: ["Historical custom service"], defaultServiceName: "Historical custom service" });
  const [historical] = await db.insert(events).values({ name: "Historical custom service", date: "2020-01-01", category: "other" }).returning();
  await db.insert(attendance).values({ eventId: historical.id, userId: memberId, zoneId, recordedBy: recorderId });
  await initializeServices(client);
  await initializeServices(client);
  const [upgraded] = await db.select().from(recurringServices).where(eq(recurringServices.name, "Historical custom service"));
  assert.deepEqual(upgraded.weekdays, [0,1,2,3,4,5,6]);
  const [config] = await db.select().from(churchConfig);
  assert.equal(config.defaultServiceId, upgraded.id);
  assert.equal((await db.select().from(events).where(eq(events.id, historical.id)))[0].recurringServiceId, upgraded.id);
  assert.equal((await db.select().from(attendance).where(eq(attendance.eventId, historical.id))).length, 1);
});


test("admin backdated check-in links to the earlier service and rejects other weeks and roles", async () => {
  const member = { id: memberId, name: "Test", status: "Member" as const };
  const profile = { id: recorderId, role: "admin", zoneId };
  const start = churchWeekStart(today);
  const [past] = await db.insert(events).values({ name: "Week attendance test", category: "other", date: start }).returning();
  if (start !== today) {
    for (const role of ["secretariat", "zonal_leader", "member"]) {
      assert.equal((await recordAttendanceForProfile(db, { ...profile, role }, past.id, member)).ok, false);
    }
  }
  assert.equal((await recordAttendanceForProfile(db, profile, past.id, member)).ok, true);
  assert.equal((await recordAttendanceForProfile(db, profile, past.id, member)).ok, false);
  const [stored] = await db.select().from(attendance).where(and(eq(attendance.eventId, past.id), eq(attendance.userId, memberId)));
  assert.equal(stored.recordedBy, recorderId);
  for (const date of [shiftDate(start, -1), shiftDate(today, 1)]) {
    const [locked] = await db.insert(events).values({ name: "Locked attendance test", category: "other", date }).returning();
    assert.equal((await recordAttendanceForProfile(db, profile, locked.id, member)).ok, false);
    assert.equal((await db.select().from(attendance).where(eq(attendance.eventId, locked.id))).length, 0);
  }
});


test("tablet check-in records only today's active members and blocks duplicates and other roles", async () => {
  const profile = { id: recorderId, role: "admin", zoneId };
  const [event] = await db.insert(events).values({ name: "Tablet service", category: "other", date: today }).returning();
  for (const role of ["member", "zonal_leader", "superadmin"]) {
    assert.equal((await recordTabletAttendanceForProfile(db, { ...profile, role }, event.id, memberId)).ok, false);
  }
  const [inactive] = await db.insert(users).values({ id: randomUUID(), firstName: "Inactive", role: "member", status: "inactive", zoneId }).returning();
  assert.equal((await recordTabletAttendanceForProfile(db, profile, event.id, inactive.id)).ok, false);
  assert.equal((await recordTabletAttendanceForProfile(db, profile, event.id, guestId)).ok, false);
  assert.equal((await recordTabletAttendanceForProfile(db, profile, event.id, "bad-id")).ok, false);
  const attempts = await Promise.all(Array.from({ length: 2 }, () => recordTabletAttendanceForProfile(db, { ...profile, role: "secretariat" }, event.id, memberId)));
  assert.equal(attempts.filter(result => result.ok).length, 1);
  const [stored] = await db.select().from(attendance).where(eq(attendance.eventId, event.id));
  assert.equal(stored.userId, memberId);
  assert.equal(stored.recordedBy, recorderId);
  assert.equal(stored.zoneId, zoneId);
  for (const date of [shiftDate(today, -1), shiftDate(today, 1)]) {
    const [other] = await db.insert(events).values({ name: "Tablet locked service", category: "other", date }).returning();
    assert.equal((await recordTabletAttendanceForProfile(db, profile, other.id, memberId)).ok, false);
    assert.equal((await db.select().from(attendance).where(eq(attendance.eventId, other.id))).length, 0);
  }
});


test("per-zone fellowships create one concurrent-safe occurrence per host and preserve old shared history", async () => {
  const [schedule] = await db.insert(recurringServices).values({ name: "Hosted fellowship", weekdays: [weekdayOf(today)], perZone: true }).returning();
  const [legacy] = await db.insert(events).values({ name: schedule.name, category: "other", date: today, recurringServiceId: schedule.id }).returning();
  await db.insert(attendance).values({ eventId: legacy.id, userId: memberId, zoneId, recordedBy: recorderId });
  await Promise.all(Array.from({ length: 4 }, () => ensureServicesForDate(db, today)));
  const occurrences = await db.select().from(events).where(eq(events.recurringServiceId, schedule.id));
  assert.equal(occurrences.filter(event => event.hostZoneId).length, 2);
  assert.equal(occurrences.find(event => event.id === legacy.id)?.hostZoneId, null);
  assert.equal((await db.select().from(attendance).where(eq(attendance.eventId, legacy.id))).length, 1);
  assert.equal((await recordAttendanceForProfile(db, { id: recorderId, role: "admin", zoneId }, legacy.id, { id: memberId, name: "Test", status: "Member" })).ok, false);
  const [newZone] = await db.insert(zones).values({ name: "New fellowship zone", abbreviation: "NFZ" }).returning();
  await ensureServicesForDate(db, today);
  assert.equal((await db.select().from(events).where(and(eq(events.recurringServiceId, schedule.id), eq(events.hostZoneId, newZone.id)))).length, 1);
});

test("visiting members count toward the host fellowship while retaining their home zone", async () => {
  const [host] = await db.select().from(events).where(and(eq(events.name, "Hosted fellowship"), eq(events.hostZoneId, otherZoneId)));
  const leader = { id: recorderId, role: "zonal_leader", zoneId: otherZoneId };
  const member = { id: memberId, name: "Visitor", status: "Member" as const, zoneId: otherZoneId };
  assert.equal((await recordAttendanceForProfile(db, { ...leader, zoneId }, host.id, member)).ok, false, "home leader cannot record another host's meeting");
  assert.equal((await recordAttendanceForProfile(db, leader, host.id, member)).ok, true);
  const [stored] = await db.select().from(attendance).where(and(eq(attendance.eventId, host.id), eq(attendance.userId, memberId)));
  assert.equal(stored.zoneId, otherZoneId);
  assert.equal(stored.homeZoneId, zoneId);
  assert.equal((await db.select().from(users).where(eq(users.id, memberId)))[0].zoneId, zoneId);
  assert.equal((await recordAttendanceForProfile(db, leader, host.id, member)).ok, false);
  assert.equal((await recordAttendanceForProfile(db, leader, host.id, { id: guestId, name: "Visitor guest", status: "Guest" }, zoneId)).ok, true, "guest is recorded at the host, not a browser-supplied zone");
  const [other] = await db.select().from(events).where(and(eq(events.name, "Hosted fellowship"), eq(events.hostZoneId, zoneId)));
  assert.equal((await recordTabletAttendanceForProfile(db, { ...leader, role: "admin" }, other.id, memberId)).ok, true);
  await assert.rejects(db.insert(events).values({ name: "Hosted fellowship", category: "other", date: today, hostZoneId: zoneId }));
});
