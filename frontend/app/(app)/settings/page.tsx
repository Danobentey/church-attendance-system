import Link from "next/link";
import { Church, CalendarClock, DatabaseBackup, ScrollText, ArrowUpRight, ShieldCheck } from "lucide-react";
import PageHeader from "../_components/ui/PageHeader";

const items = [
  { href: "/settings/sync", title: "Production sync", description: "Pair computers, sync offline work, and resolve conflicting edits.", icon: DatabaseBackup },
  { href: "/settings/church-profile", title: "Church profile", description: "Your church name, address, contact details, and logo.", icon: Church },
  { href: "/settings/services-setup", title: "Recurring services", description: "Plan service days, pause schedules, and choose a default.", icon: CalendarClock },
  { href: "/settings/users", title: "User management", description: "Manage staff accounts, roles, and assigned zones.", icon: ShieldCheck },
  { href: "/settings/backup-export", title: "Backup & export", description: "Download a complete copy of your church records.", icon: DatabaseBackup },
  { href: "/settings/audit-log", title: "Audit log", description: "Review sign-ins, check-ins, and other staff activity.", icon: ScrollText },
];
export default function SettingsPage() {
  return <div className="space-y-6"><PageHeader eyebrow="Administration" title="Settings" description="Manage your church workspace, services, and staff access." />
    <div className="grid gap-4 md:grid-cols-2">{items.map((item) => <Link key={item.href} href={item.href} className="surface group flex items-start gap-4 p-5 transition-colors hover:border-accent sm:p-6"><span className="rounded-xl bg-accent-soft p-3 text-accent"><item.icon size={22} aria-hidden="true" /></span><span className="min-w-0 flex-1"><span className="block font-semibold text-zinc-900 group-hover:text-accent">{item.title}</span><span className="mt-2 block text-sm leading-relaxed text-zinc-500">{item.description}</span></span><ArrowUpRight size={17} aria-hidden="true" className="mt-1 shrink-0 text-zinc-400 group-hover:text-accent" /></Link>)}</div>
  </div>;
}

export const metadata = { title: "Settings | Church Attendance" };
