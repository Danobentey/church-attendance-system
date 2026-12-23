import { and, eq, isNull, sql } from "drizzle-orm";
import type { db } from "./db";
import { events, recurringServices, zones } from "./db/schema";
import { weekdayOf } from "./church-date";

export type ServiceDatabase = Pick<typeof db, "select" | "insert" | "update" | "transaction">;

/** One occurrence per schedule/date/host, serialized to make concurrent generation idempotent. */
export async function ensureServicesForDate(database: ServiceDatabase, date: string) {
  const schedules = await database.select().from(recurringServices).where(eq(recurringServices.active, true));
  const hostZones = await database.select({ id: zones.id }).from(zones);
  for (const schedule of schedules.filter(s => s.weekdays.includes(weekdayOf(date)))) {
    for (const host of schedule.perZone ? hostZones : [{ id: null }]) {
      await database.transaction(async tx => {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${schedule.id + date + (host.id ?? "central")}))`);
        const hostCondition = host.id ? eq(events.hostZoneId, host.id) : isNull(events.hostZoneId);
        const [existing] = await tx.select({ id: events.id }).from(events)
          .where(and(eq(events.recurringServiceId, schedule.id), eq(events.date, date), hostCondition)).limit(1);
        if (existing) return;
        // Never guess a host for an old shared fellowship or reassign its attendance.
        const [legacy] = await tx.select({ id: events.id }).from(events)
          .where(and(isNull(events.recurringServiceId), hostCondition, eq(events.date, date), sql`lower(trim(${events.name})) = lower(${schedule.name})`))
          .orderBy(events.createdAt, events.id).limit(1);
        if (legacy) await tx.update(events).set({ recurringServiceId: schedule.id }).where(eq(events.id, legacy.id));
        else await tx.insert(events).values({ recurringServiceId: schedule.id, name: schedule.name,
          hostZoneId: host.id, category: schedule.category, date, weekday: weekdayOf(date) }).onConflictDoNothing();
      });
    }
  }
}
