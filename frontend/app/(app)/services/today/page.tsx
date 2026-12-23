import PageHeader, { secondaryButton } from "../../_components/ui/PageHeader";
import { getMembersZoneOptions } from "@/app/lib/members";
import { getProfile } from "@/app/lib/auth";
import { churchDate } from "@/app/lib/church-date";
import OneOffServiceForm from "./OneOffServiceForm";
import Link from "next/link";
import ServiceCards from "./service-cards";

export default async function ServiceTodayPage() {
  const profile = await getProfile();
  const zones = profile?.role === "admin" ? await getMembersZoneOptions(profile) : [];
  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Service" title={profile?.role === "admin" ? "This week’s services" : "Today’s services"} description={profile?.role === "admin" ? "Record attendance for today or an earlier existing service this week. Weeks run Sunday–Saturday in Africa/Lagos." : "Choose today’s service to record attendance."} actions={<Link href="/settings/services-setup" className={secondaryButton}>Recurring schedules</Link>} />

      <div className="rounded-xl border border-zinc-200 bg-white p-5">
        <ServiceCards />
      </div>
      {profile?.role === "admin" && <details className="surface"><summary className="cursor-pointer px-5 py-4 text-sm font-semibold">Add a one-off service</summary><OneOffServiceForm zones={zones} today={churchDate()} /></details>}
    </div>
  );
}

export const metadata = { title: "Today’s services | Church Attendance" };
