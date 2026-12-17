import { redirect } from "next/navigation";
import { and, eq, isNotNull } from "drizzle-orm";
import { getProfile } from "@/app/lib/auth";
import { db } from "@/app/lib/db";
import { users, zones } from "@/app/lib/db/schema";
import { getPreferredEventIdForDate, getTodayEventsWithDefault } from "@/app/lib/events";
import { personName } from "@/app/lib/person-name";
import { churchDate } from "@/app/lib/church-date";
import { canUseTabletMode } from "@/app/lib/tablet-attendance-store";
import TabletCheckIn from "./TabletCheckIn";

export default async function TabletPage() {
  const profile = await getProfile();
  if (!profile) redirect("/login");
  if (!canUseTabletMode(profile.role)) redirect("/check-in");
  const [zoneRows, members, services] = await Promise.all([
    db.select({ id: zones.id, name: zones.name }).from(zones).orderBy(zones.name),
    db.select({ id: users.id, firstName: users.firstName, lastName: users.lastName, fullName: users.fullName, zoneId: users.zoneId }).from(users)
      .where(and(eq(users.role, "member"), eq(users.status, "active"), isNotNull(users.zoneId))),
    getTodayEventsWithDefault(),
  ]);
  const preferred = await getPreferredEventIdForDate(services);
  return <TabletCheckIn zones={zoneRows} members={members.map(member => ({ id: member.id, name: personName(member.firstName, member.lastName, member.fullName), zoneId: member.zoneId! })).sort((a, b) => a.name.localeCompare(b.name))}
    services={services.map(service => ({ id: service.id, name: service.name }))} initialServiceId={preferred ?? ""} today={churchDate()} />;
}

export const metadata = { title: "Tablet check-in | Church Attendance" };
