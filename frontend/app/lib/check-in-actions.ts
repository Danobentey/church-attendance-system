"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "./db";
import { attendance } from "./db/schema";
import { getProfile } from "./auth";
import { logAuditEvent } from "./audit";
import { recordAttendanceForProfile } from "./attendance-store";
import type { AttendanceResult } from "./attendance-store";
import type { CheckInPerson } from "./check-in";

export type RecordAttendanceResult = AttendanceResult;

export async function recordAttendance(eventId: string, person: CheckInPerson, guestZoneId?: string): Promise<RecordAttendanceResult> {
  const profile = await getProfile();
  if (!profile) return { ok: false, error: "Not authenticated." };
  try {
    const result = await recordAttendanceForProfile(db, profile, eventId, person, guestZoneId);
    if (result.ok) await logAuditEvent(profile.id, "check_in", { targetType: person.status === "Member" ? "member" : "guest", targetId: person.id, metadata: { eventId } });
    return result;
  } catch (error) {
    console.error("Recording attendance failed", error);
    return { ok: false, error: "Could not record attendance. Please try again." };
  }
}

export async function getCheckedInPeople(eventId: string): Promise<string[]> {
  const profile = await getProfile();
  if (!profile || !["admin", "secretariat", "zonal_leader"].includes(profile.role) || !z.string().uuid().safeParse(eventId).success) return [];
  if (profile.role === "zonal_leader" && !profile.zoneId) return [];
  const rows = await db.select({ userId: attendance.userId, guestId: attendance.guestId }).from(attendance)
    .where(and(eq(attendance.eventId, eventId), profile.role === "zonal_leader" ? eq(attendance.zoneId, profile.zoneId!) : undefined));
  return rows.map((r) => r.userId ? `Member-${r.userId}` : `Guest-${r.guestId}`);
}
