import { and, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { db } from "@/app/lib/db";
import { attendance, events, users, zones } from "@/app/lib/db/schema";
import type { getProfile } from "@/app/lib/auth";
import { personName } from "./person-name";

type Profile = Awaited<ReturnType<typeof getProfile>>;

export type { MemberRow } from "./member-directory";
import { memberDirectoryScope, type MemberRow } from "./member-directory";

/**
 * Returns zones available for filter: all for admin/secretariat, only own zone for zonal leader.
 */
export async function getMembersZoneOptions(profile: Profile) {
  const scope = memberDirectoryScope(profile);
  if (!scope.allowed) return [];
  const zoneId = scope.zoneId;

  if (zoneId) {
    const list = await db
      .select({ id: zones.id, name: zones.name })
      .from(zones)
      .where(eq(zones.id, zoneId));
    return list;
  }

  return db
    .select({ id: zones.id, name: zones.name })
    .from(zones)
    .orderBy(zones.name);
}

/**
 * Returns members (role = 'member') with optional search and zone filter.
 * Scoped by profile: zonal leader only sees their zone.
 */
export async function getMembers(
  profile: Profile,
  options: { search?: string; zoneId?: string; status?: "active" | "inactive" } = {}
): Promise<MemberRow[]> {
  const scope = memberDirectoryScope(profile);
  if (!scope.allowed) return [];
  const profileZoneId = scope.zoneId;
  const { search, zoneId: filterZoneId } = options;

  const baseConditions = [eq(users.role, "member")];
  if (profileZoneId) {
    baseConditions.push(eq(users.zoneId, profileZoneId));
  }
  if (filterZoneId) {
    baseConditions.push(eq(users.zoneId, filterZoneId));
  }

  if (options.status) baseConditions.push(eq(users.status, options.status));

  const searchTrimmed = search?.trim();
  if (searchTrimmed) {
    const term = `%${searchTrimmed}%`;
    baseConditions.push(
      or(
        ilike(users.firstName, term),
        ilike(users.fullName, term),
        ilike(users.lastName, term),
        ilike(users.phoneNumber, term)
      )!
    );
  }

  const members = await db
    .select({
      id: users.id,
      firstName: users.firstName,
      fullName: users.fullName,
      lastName: users.lastName,
      phoneNumber: users.phoneNumber,
      zoneIdentifier: users.zoneIdentifier,
      zoneId: users.zoneId,
      zoneName: zones.name,
      status: users.status,
    })
    .from(users)
    .leftJoin(zones, eq(users.zoneId, zones.id))
    .where(and(...baseConditions))
    .orderBy(users.lastName, users.firstName);

  if (members.length === 0) {
    return [];
  }

  const userIds = members.map((m) => m.id);

  // Last attendance per user: max event date
  const lastAttendanceRows = await db
    .select({
      userId: attendance.userId,
      lastDate: sql<string>`max(${events.date})::text`.as("last_date"),
    })
    .from(attendance)
    .innerJoin(events, eq(attendance.eventId, events.id))
    .where(inArray(attendance.userId, userIds))
    .groupBy(attendance.userId);

  const lastByUser = new Map(
    lastAttendanceRows
      .filter((r) => r.userId != null)
      .map((r) => [r.userId!, r.lastDate ?? null])
  );

  return members.map((m) => ({
    id: m.id,
    firstName: m.firstName,
    lastName: m.lastName ?? "",
    fullName: personName(m.firstName, m.lastName, m.fullName),
    phoneNumber: m.phoneNumber,
    zoneIdentifier: m.zoneIdentifier,
    zoneId: m.zoneId,
    zoneName: m.zoneName,
    status: m.status,
    lastAttendance: lastByUser.get(m.id) ?? null,
  }));
}
