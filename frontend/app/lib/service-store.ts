import { and, eq, isNull, sql } from "drizzle-orm";
import type { db } from "./db";
import { events, recurringServices } from "./db/schema";
import { weekdayOf } from "./church-date";

export type ServiceDatabase = Pick<typeof db, "select" | "insert" | "update" | "transaction">;

/** One dated occurrence per active schedule/day, even across concurrent requests.
 * Adopt an existing unlinked occurrence by name to preserve its attendance IDs. */
export async function ensureServicesForDate(database: ServiceDatabase, date: string) {
  const schedules = await database.select().from(recurringServices).where(eq(recurringServices.active, true));
  for (const schedule of schedules.filter((s) => s.weekdays.includes(weekdayOf(date)))) {
    await database.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${schedule.id + date}))`);
      const [existing] = await tx.select({ id: events.id }).from(events)
        .where(and(eq(events.recurringServiceId, schedule.id), eq(events.date, date))).limit(1);
      if (existing) return;
      const [legacy] = await tx.select({ id: events.id }).from(events)
        .where(and(isNull(events.recurringServiceId), eq(events.date, date), sql`lower(trim(${events.name})) = lower(${schedule.name})`))
        .orderBy(events.createdAt, events.id).limit(1);
      if (legacy) {
        await tx.update(events).set({ recurringServiceId: schedule.id }).where(eq(events.id, legacy.id));
      } else {
        await tx.insert(events).values({ recurringServiceId: schedule.id, name: schedule.name,
          category: schedule.category, date, weekday: weekdayOf(date) }).onConflictDoNothing();
      }
    });
  }
}
