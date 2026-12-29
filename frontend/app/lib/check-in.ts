import { and, eq } from "drizzle-orm";
import { personName } from "./person-name";
import { db } from "@/app/lib/db";
import { guests, users } from "@/app/lib/db/schema";
import { getProfile } from "@/app/lib/auth";
import { getMembers } from "@/app/lib/members";

export type CheckInPerson = {
  id: string;
  name: string;
  phone?: string;
  status: "Member" | "Guest";
  /** Required for members (their zone). Not set for guests; server uses recorder zone. */
  zoneId?: string;
};

/**
 * Returns members for the check-in list. Scoped by profile (zonal leader sees only their zone).
 */
export async function getCheckInMembers(): Promise<CheckInPerson[]> {
  const profile = await getProfile();
  if (!profile || !["admin", "secretariat", "zonal_leader"].includes(profile.role)) return [];
  if (profile.role === "zonal_leader" && !profile.zoneId) return [];
  if (profile.role === "zonal_leader") {
    const members = await db.select({ id: users.id, firstName: users.firstName, lastName: users.lastName, fullName: users.fullName, phoneNumber: users.phoneNumber, zoneId: users.zoneId }).from(users)
      .where(and(eq(users.role, "member"), eq(users.status, "active")));
    // Visitors' names are needed at the host meeting, but their contact details are not.
    return members.map(member => ({ id: member.id, name: personName(member.firstName, member.lastName, member.fullName), status: "Member" as const, phone: member.zoneId === profile.zoneId ? member.phoneNumber ?? undefined : undefined, zoneId: member.zoneId ?? undefined }));
  }
  const rows = await getMembers(profile, { status: "active" });
  return rows.map((m) => ({
    id: m.id,
    name: m.fullName,
    phone: m.phoneNumber ?? undefined,
    status: "Member" as const,
    zoneId: m.zoneId ?? undefined,
  }));
}

/**
 * Returns guests for the check-in list. All guests (no zone on guest record).
 */
export async function getCheckInGuests(): Promise<CheckInPerson[]> {
  const profile = await getProfile();
  if (!profile || !["admin", "secretariat", "zonal_leader"].includes(profile.role)) return [];
  if (profile.role === "zonal_leader" && !profile.zoneId) return [];
  const rows = await db
    .select({
      id: guests.id,
      firstName: guests.firstName,
      lastName: guests.lastName,
      phoneNumber: guests.phoneNumber,
    })
    .from(guests)
    .orderBy(guests.lastName, guests.firstName);

  return rows.map((g) => ({
    id: g.id,
    name: `${g.firstName} ${g.lastName}`.trim(),
    phone: g.phoneNumber ?? undefined,
    status: "Guest" as const,
  }));
}
