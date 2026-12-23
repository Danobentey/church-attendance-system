"use server";

import { and, eq, gte, lte } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/app/lib/db";
import { events, zones, recurringServices } from "@/app/lib/db/schema";
import { getProfile } from "@/app/lib/auth";
import { churchDate, churchWeekStart, weekdayOf } from "./church-date";
import { ensureServicesForDate } from "./service-store";
import { z } from "zod";
import { logAuditEvent } from "@/app/lib/audit";

export type EventCategory =
  | "church_service"
  | "seminar"
  | "lecture"
  | "other";

export type EventForList = {
  id: string;
  name: string;
  category: EventCategory;
  date: string;
  weekday: number | null;
  recurringServiceId: string | null;
  hostZoneId: string | null;
  hostZoneName: string | null;
  perZone: boolean | null;
};

/**
 * Given today's events and date, returns the event id to auto-select:
 * prefers the configured schedule ID when it has an occurrence today.
 */
export async function getPreferredEventIdForDate(
  eventsForDate: EventForList[]
): Promise<string | null> {
  if (eventsForDate.length === 0) return null;
  const profile = await getProfile();
  if (profile?.role === "zonal_leader") {
    const ownFellowship = eventsForDate.find(event => event.hostZoneId === profile.zoneId);
    if (ownFellowship) return ownFellowship.id;
  }
  const { getChurchConfig } = await import("./settings");
  const config = await getChurchConfig();
  // Stable schedule ID survives renames. Legacy name supports existing config.
  const match = eventsForDate.find((e) => config?.defaultServiceId
    ? e.recurringServiceId === config.defaultServiceId
    : e.name.toLowerCase().trim() === config?.defaultServiceName?.toLowerCase().trim());
  if (match) return match.id;
  return eventsForDate[0]?.id ?? null;
}

/**
 * Returns today’s services, generating any missing scheduled occurrences.
 * Schedules are persisted and generated independently of existing one-off services.
 * Note: This is called during render so it must NOT call revalidatePath.
 */
export async function getTodayEventsWithDefault(): Promise<EventForList[]> {
  const profile = await getProfile();
  if (!profile || !["admin", "secretariat", "zonal_leader"].includes(profile.role)) return [];
  const today = churchDate();
  await ensureServicesForDate(db, today);
  return (await getAttendanceServiceOptions()).filter(event => event.date === today);
}

/**
 * Returns events for a given date for authenticated operational staff.
 */
export async function getEventsForDate(
  date: string
): Promise<EventForList[]> {
  const profile = await getProfile();
  if (!profile || !["admin", "secretariat", "zonal_leader"].includes(profile.role)) return [];

  const rows = await db
    .select({
      hostZoneId: events.hostZoneId,
      hostZoneName: zones.name,
      perZone: recurringServices.perZone,
      id: events.id,
      recurringServiceId: events.recurringServiceId,
      name: events.name,
      category: events.category,
      date: events.date,
      weekday: events.weekday,
    })
    .from(events)
    .leftJoin(zones, eq(events.hostZoneId, zones.id))
    .leftJoin(recurringServices, eq(events.recurringServiceId, recurringServices.id))
    .where(eq(events.date, date))
    .orderBy(events.createdAt);

  return rows.map((r) => ({
    id: r.id,
    recurringServiceId: r.recurringServiceId,
    name: r.hostZoneName ? `${r.name} · ${r.hostZoneName}` : r.name,
    hostZoneId: r.hostZoneId, hostZoneName: r.hostZoneName, perZone: r.perZone,
    category: r.category,
    date: r.date,
    weekday: r.weekday,
  }));
}

/**
 * Returns events in a date range (inclusive). For attendance log filter dropdown.
 */
export async function getEventsInDateRange(
  dateFrom: string,
  dateTo: string
): Promise<EventForList[]> {
  const profile = await getProfile();
  if (!profile || !["admin", "secretariat", "zonal_leader"].includes(profile.role)) return [];

  const rows = await db
    .select({
      hostZoneId: events.hostZoneId,
      hostZoneName: zones.name,
      perZone: recurringServices.perZone,
      id: events.id,
      recurringServiceId: events.recurringServiceId,
      name: events.name,
      category: events.category,
      date: events.date,
      weekday: events.weekday,
    })
    .from(events)
    .leftJoin(zones, eq(events.hostZoneId, zones.id))
    .leftJoin(recurringServices, eq(events.recurringServiceId, recurringServices.id))
    .where(and(gte(events.date, dateFrom), lte(events.date, dateTo)))
    .orderBy(events.date, events.createdAt);

  return rows.map((r) => ({
    id: r.id,
    recurringServiceId: r.recurringServiceId,
    name: r.hostZoneName ? `${r.name} · ${r.hostZoneName}` : r.name,
    hostZoneId: r.hostZoneId, hostZoneName: r.hostZoneName, perZone: r.perZone,
    category: r.category,
    date: r.date,
    weekday: r.weekday,
  }));
}

export type CreateEventInput = {
  name: string;
  category: EventCategory;
  date: string;
  hostZoneId?: string;
};

export type CreateEventResult =
  | { ok: true; eventId: string }
  | { ok: false; error: string };

/**
 * Creates a one-off service. Admin authorization is enforced here.
 */
export async function createEvent(
  input: CreateEventInput
): Promise<CreateEventResult> {
  const profile = await getProfile();
  if (!profile) {
    return { ok: false, error: "Not authenticated." };
  }

  if (profile.role !== "admin") return { ok: false, error: "Only admin can create services." };
  const parsed = z.object({ name: z.string().trim().min(1).max(200),
    hostZoneId: z.string().uuid().optional(), date: z.iso.date(), category: z.enum(["church_service", "seminar", "lecture", "other"]) }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Enter a name, valid date, and category." };
  if (parsed.data.hostZoneId) {
    const [host] = await db.select({ id: zones.id }).from(zones).where(eq(zones.id, parsed.data.hostZoneId));
    if (!host) return { ok: false, error: "Choose an existing host zone." };
  }
  const name = parsed.data.name;
  const weekday = weekdayOf(parsed.data.date);

  const [event] = await db
    .insert(events)
    .values({
      name,
      hostZoneId: parsed.data.hostZoneId,
      category: parsed.data.category,
      date: parsed.data.date,
      weekday,
    })
    .onConflictDoNothing()
    .returning({ id: events.id });

  if (!event) {
    return { ok: false, error: "A service with this name already exists for this date and host zone." };
  }
  await logAuditEvent(profile.id, "event_created", { targetType: "event", targetId: event.id });
  revalidatePath("/services/today");
  revalidatePath("/", "layout");
  revalidatePath("/settings/services-setup");
  return { ok: true, eventId: event.id };
}

/** Only admins receive earlier existing services; never synthesize historical occurrences. */
export async function getAttendanceServiceOptions(): Promise<EventForList[]> {
  const profile = await getProfile();
  if (!profile || !["admin", "secretariat", "zonal_leader"].includes(profile.role)) return [];
  const today = churchDate();
  const options = profile.role === "admin" ? await getEventsInDateRange(churchWeekStart(today), today) : await getEventsForDate(today);
  return options.filter(event => !(event.perZone && !event.hostZoneId) &&
    (profile.role !== "zonal_leader" || !event.hostZoneId || event.hostZoneId === profile.zoneId));
}
