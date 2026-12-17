"use server";

import { getProfile } from "./auth";
import { db } from "./db";
import { logAuditEvent } from "./audit";
import { recordTabletAttendanceForProfile } from "./tablet-attendance-store";

export async function recordTabletAttendance(eventId: string, memberId: string) {
  const profile = await getProfile();
  if (!profile) return { ok: false as const, error: "Your staff session has ended. Please ask a staff member to sign in again." };
  try {
    const result = await recordTabletAttendanceForProfile(db, profile, eventId, memberId);
    if (result.ok) await logAuditEvent(profile.id, "check_in", { targetType: "member", targetId: memberId, metadata: { eventId, source: "tablet" } });
    return result;
  } catch {
    return { ok: false as const, error: "Attendance could not be saved. Please try again or ask a staff member for help." };
  }
}
