import { and, eq } from "drizzle-orm";
import { getProfile } from "@/app/lib/auth";
import { db } from "@/app/lib/db";
import { users, zones } from "@/app/lib/db/schema";
import { logAuditEvent } from "@/app/lib/audit";
import { csvCell } from "@/app/lib/csv";
import { MEMBER_CSV_HEADER } from "@/app/lib/member-import";
import { personName } from "@/app/lib/person-name";

export async function GET() {
  const profile = await getProfile();
  if (!profile) return new Response("Unauthorized", { status: 401 });
  await logAuditEvent(profile.id, "export", { targetType: "members" });

  const isZonalLeader = profile.role === "zonal_leader";
  const zoneId = profile.zoneId ?? null;
  const conditions = [eq(users.role, "member")];
  if (isZonalLeader && zoneId) {
    conditions.push(eq(users.zoneId, zoneId));
  }

  const members = await db
    .select({
      firstName: users.firstName,
      fullName: users.fullName,
      lastName: users.lastName,
      phoneNumber: users.phoneNumber,
      email: users.email,
      zoneId: users.zoneId,
      zoneName: zones.name,
      status: users.status,
    })
    .from(users)
    .leftJoin(zones, eq(users.zoneId, zones.id))
    .where(and(...conditions))
    .orderBy(users.lastName, users.firstName);

  const header = `${MEMBER_CSV_HEADER},status\n`;
  const body = members
    .map((m) =>
      [m.firstName, m.lastName, personName(m.firstName, m.lastName, m.fullName), m.phoneNumber, m.email, m.zoneName, m.status ?? "active"]
        .map(csvCell)
        .join(",")
    )
    .join("\n");
  const csv = header + body;

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="members-export.csv"',
    },
  });
}
