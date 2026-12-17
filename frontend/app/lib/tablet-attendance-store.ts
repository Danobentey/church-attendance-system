import type { db } from "./db";
import type { Recorder } from "./attendance-store";
import { recordAttendanceForProfile } from "./attendance-store";

export function canUseTabletMode(role: string): boolean {
  return role === "admin" || role === "secretariat";
}

/** A walk-up terminal always records today, even when its staff operator is an admin. */
export async function recordTabletAttendanceForProfile(database: Pick<typeof db, "select" | "insert">, profile: Recorder, eventId: string, memberId: string) {
  if (!canUseTabletMode(profile.role)) return { ok: false as const, error: "Only admin or secretariat can enable tablet mode." };
  return recordAttendanceForProfile(database, profile, eventId, { id: memberId, status: "Member", name: "" }, undefined, { todayOnly: true });
}
