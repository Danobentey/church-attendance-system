import { getCheckInMembers, getCheckInGuests } from "@/app/lib/check-in";
import { getProfile } from "@/app/lib/auth";
import { getMembersZoneOptions } from "@/app/lib/members";
import CheckInContent from "./_components/CheckInContent";

export default async function CheckInPage() {
  const [initialMembers, initialGuests] = await Promise.all([
    getCheckInMembers(),
    getCheckInGuests(),
  ]);

  const profile = await getProfile();
  const zoneOptions = profile ? await getMembersZoneOptions(profile) : [];
  return (
    <CheckInContent
      restrictToZone={profile?.role === "zonal_leader"}
      canUseTabletMode={profile?.role === "admin" || profile?.role === "secretariat"}
      zoneOptions={zoneOptions}
      initialZoneId={profile?.zoneId ?? ""}
      initialMembers={initialMembers}
      initialGuests={initialGuests}
    />
  );
}

export const metadata = { title: "Check-in | Church Attendance" };
