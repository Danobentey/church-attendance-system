import { eq } from "drizzle-orm";
import { z } from "zod";
import type { db } from "./db";
import { attendance, events, guests, users, zones, recurringServices } from "./db/schema";
import { churchDate } from "./church-date";
import { canRecordAttendanceOnDate } from "./attendance-permissions";
import type { CheckInPerson } from "./check-in";

export type Recorder = { id: string; role: string; zoneId: string | null };
export type AttendanceResult = { ok: true } | { ok: false; error: string };
type AttendanceDatabase = Pick<typeof db, "select" | "insert">;

export async function recordAttendanceForProfile(database: AttendanceDatabase, profile: Recorder, eventId: string, person: CheckInPerson, guestZoneId?: string, options: { todayOnly?: boolean } = {}): Promise<AttendanceResult> {
  if (!["admin", "secretariat", "zonal_leader"].includes(profile.role)) return { ok: false, error: "You cannot record attendance." };
  if (!z.string().uuid().safeParse(eventId).success || !z.string().uuid().safeParse(person.id).success || !["Member", "Guest"].includes(person.status)) {
    return { ok: false, error: "Invalid service or person." };
  }
  if (profile.role === "zonal_leader" && !profile.zoneId) return { ok: false, error: "You need an assigned zone." };
  const [event] = await database.select({ id: events.id, date: events.date, hostZoneId: events.hostZoneId, perZone: recurringServices.perZone }).from(events).leftJoin(recurringServices, eq(events.recurringServiceId, recurringServices.id)).where(eq(events.id, eventId)).limit(1);
  if (event && options.todayOnly && event.date !== churchDate()) return { ok: false, error: "Tablet check-in is only available for today’s service. Please ask a staff member to refresh the screen." };
  if (!event || !canRecordAttendanceOnDate(profile.role, event.date)) return { ok: false, error: "Select an eligible service. Staff can record today; admins can also record earlier services this week (Sunday–Saturday, Africa/Lagos)." };
  if (event.perZone && !event.hostZoneId) return { ok: false, error: "Choose a fellowship with an identified host zone. Older shared records are read-only." };
  if (event.hostZoneId && profile.role === "zonal_leader" && event.hostZoneId !== profile.zoneId) return { ok: false, error: "You can only record fellowships hosted by your assigned zone." };
  let homeZoneId: string | null = null;
  let zoneId: string | null;
  if (person.status === "Member") {
    const [member] = await database.select().from(users).where(eq(users.id, person.id)).limit(1);
    if (!member || member.status !== "active" || member.role !== "member") return { ok: false, error: "Active member not found." };
    homeZoneId = member.zoneId;
    zoneId = event.hostZoneId ?? member.zoneId;
    if (!zoneId) return { ok: false, error: "Assign the member to a zone first." };
    if (profile.role === "zonal_leader" && profile.zoneId !== zoneId) return { ok: false, error: "You can only check in members of your zone." };
  } else {
    const [guest] = await database.select({ id: guests.id }).from(guests).where(eq(guests.id, person.id)).limit(1);
    if (!guest) return { ok: false, error: "Guest not found." };
    zoneId = event.hostZoneId ?? (profile.role === "zonal_leader" ? profile.zoneId : (guestZoneId || profile.zoneId));
    if (!zoneId || !z.string().uuid().safeParse(zoneId).success) return { ok: false, error: "Select a recording zone for the guest." };
    if (profile.role === "zonal_leader" && !event.hostZoneId && guestZoneId && guestZoneId !== profile.zoneId) return { ok: false, error: "You can only record guests in your zone." };
    const [zone] = await database.select({ id: zones.id }).from(zones).where(eq(zones.id, zoneId)).limit(1);
    if (!zone) return { ok: false, error: "Recording zone not found." };
  }
  const inserted = await database.insert(attendance).values({ eventId,
    userId: person.status === "Member" ? person.id : null,
    guestId: person.status === "Guest" ? person.id : null,
    zoneId, homeZoneId, recordedBy: profile.id,
  }).onConflictDoNothing().returning({ id: attendance.id });
  return inserted.length ? { ok: true } : { ok: false, error: "Already checked in for this service." };
}
