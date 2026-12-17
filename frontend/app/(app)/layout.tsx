import { redirect } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { ShieldCheck } from "lucide-react";
import LogoutButton from "./_components/LogoutButton";
import ServiceSelect from "./_components/ServiceSelect";
import SideNav from "./_components/SideNav";
import MobileNav from "./_components/MobileNav";
import HeaderContext from "./_components/HeaderContext";
import { ToastProvider } from "./_components/Toast";
import { SelectedServiceProvider } from "./selected-service";
import { churchDate } from "@/app/lib/church-date";
import { getProfile } from "@/app/lib/auth";
import { getChurchConfig } from "@/app/lib/settings";
import { getAttendanceServiceOptions, getPreferredEventIdForDate, getTodayEventsWithDefault } from "@/app/lib/events";

const roleLabels: Record<string, string> = { admin: "Administrator", secretariat: "Secretariat", zonal_leader: "Zonal leader" };

export default async function AppLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const profile = await getProfile();
  if (!profile) redirect("/login");
  const [todayEvents, config] = await Promise.all([getTodayEventsWithDefault(), getChurchConfig()]);
  const preferredEventId = await getPreferredEventIdForDate(todayEvents);
  const selectableEvents = await getAttendanceServiceOptions();
  const churchName = config?.churchName || "COC Ikeja";
  const fullName = profile.fullName || `${profile.firstName} ${profile.lastName ?? ""}`.trim();
  const initials = `${profile.firstName?.[0] ?? ""}${profile.lastName?.[0] ?? ""}`.toUpperCase();

  return <SelectedServiceProvider selectionDay={churchDate()} initialOptions={selectableEvents.map((event) => ({ id: event.id, name: event.name, date: event.date, hostZoneId: event.hostZoneId }))} initialSelectedId={preferredEventId}>
    <ToastProvider>
      <a href="#main-content" className="skip-link">Skip to main content</a>
      <div className="app-shell">
        <aside className="app-sidebar">
          <Link href="/dashboard" className="flex min-h-24 items-center gap-3 border-b border-zinc-200 px-5 py-5 text-zinc-900">
            <span className="relative h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-white p-1"><Image src="/Church_Logo.jpeg" alt="" fill sizes="44px" className="object-contain" priority /></span>
            <span className="min-w-0"><span className="block truncate text-sm font-semibold">{churchName}</span><span className="mt-1 block text-xs text-zinc-500">Attendance workspace</span></span>
          </Link>
          <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3 pt-6"><SideNav role={profile.role} /></div>
          <div className="border-t border-zinc-200 px-3 py-3">
            <div className="mb-2 flex items-center gap-2 px-3 py-1 text-xs text-zinc-500"><ShieldCheck size={14} aria-hidden="true" />Staff access</div>
            <LogoutButton />
          </div>
        </aside>
        <div className="app-body">
          <header className="app-header">
            <div className="app-header-inner">
              <HeaderContext />
              <Link href="/dashboard" className="flex min-w-0 items-center gap-2.5 lg:hidden" aria-label={`${churchName} home`}>
                <span className="relative h-9 w-9 shrink-0"><Image src="/Church_Logo.jpeg" alt="" fill sizes="36px" className="object-contain" priority /></span>
                <span className="hidden truncate text-sm font-semibold min-[480px]:inline">{churchName}</span>
              </Link>
              <div className="flex min-w-0 items-center justify-end gap-3 sm:gap-5">
                <div className="min-w-0"><span className="mb-1 hidden text-[10px] font-medium uppercase tracking-wider text-zinc-500 sm:block">{profile.role === "admin" ? "Service · this week" : "Today’s service"}</span><ServiceSelect /></div>
                <div className="flex shrink-0 items-center gap-3 sm:border-l sm:border-zinc-200 sm:pl-5">
                  <div className="hidden max-w-40 min-w-0 sm:block"><p className="truncate text-xs font-semibold text-zinc-800">{fullName}</p><p className="mt-1 text-[11px] text-zinc-500">{roleLabels[profile.role] ?? "Staff"}</p></div>
                  <span className="avatar" aria-label={fullName}>{initials}</span>
                </div>
              </div>
            </div>
          </header>
          <main id="main-content" tabIndex={-1} className="app-content">{children}</main>
        </div>
      </div>
      <MobileNav role={profile.role} churchName={churchName} />
    </ToastProvider>
  </SelectedServiceProvider>;
}
