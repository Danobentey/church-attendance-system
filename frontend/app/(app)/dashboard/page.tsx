import Link from "next/link";
import { CalendarDays, ArrowRight, UserCheck, Users, UserPlus, Heart, ClipboardCheck } from "lucide-react";
import { getProfile } from "@/app/lib/auth";
import { getDashboardStats } from "@/app/lib/dashboard";
import { churchDate } from "@/app/lib/church-date";
import PageHeader from "../_components/ui/PageHeader";

const statCards = [
  { key: "totalAttendanceToday" as const, label: "Attendance today", description: "Across today’s services", icon: ClipboardCheck, tone: "bg-accent-soft text-accent" },
  { key: "firstTimersToday" as const, label: "Guests today", description: "Guest check-ins today", icon: UserPlus, tone: "bg-zinc-100 text-zinc-700" },
  { key: "membersCount" as const, label: "Registered members", description: "People in your church", icon: Users, tone: "bg-zinc-100 text-zinc-700" },
  { key: "guestsCount" as const, label: "Registered guests", description: "All guest records", icon: Heart, tone: "bg-zinc-100 text-zinc-700" },
];

export default async function DashboardPage() {
  const profile = await getProfile();
  const stats = await getDashboardStats(profile);
  const date = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Lagos" }).format(new Date(`${churchDate()}T12:00:00Z`));
  return <div className="space-y-7">
    <PageHeader eyebrow="Overview" title={`Welcome back${profile?.firstName ? `, ${profile.firstName}` : ""}`} description="A clear view of your church, with everything you need for today’s service." actions={<p className="flex items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-600"><CalendarDays size={15} aria-hidden="true" />{date}</p>} />
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {statCards.map((card) => <article key={card.key} className="surface p-4 sm:p-5">
        <div className="flex items-start justify-between gap-2"><p className="text-xs font-medium leading-relaxed text-zinc-600">{card.label}</p><span className={`hidden rounded-lg p-2 sm:inline-flex ${card.tone}`}><card.icon size={18} aria-hidden="true" /></span></div>
        <p className="mb-2 mt-4 text-3xl font-semibold tracking-tight tabular-nums text-zinc-900 sm:text-4xl">{stats[card.key]}</p>
        <p className="text-[11px] text-zinc-500">{card.key === "membersCount" && profile?.role === "zonal_leader" ? "Members in your zone" : card.description}</p>
      </article>)}
    </div>
    <section className="grid gap-4 xl:grid-cols-[1.25fr_1fr]" aria-labelledby="today-actions-title">
      <div className="relative overflow-hidden rounded-2xl bg-[var(--nav-background)] p-6 text-white sm:p-8">
        <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/5 px-3 py-1 text-xs text-zinc-200"><CalendarDays size={12} aria-hidden="true" />Today’s workspace</p>
        <h2 id="today-actions-title" className="text-xl font-semibold tracking-tight sm:text-2xl">Make every person count.</h2>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-300">Select today’s service and record attendance as members and guests arrive.</p>
        <div className="mt-6 flex flex-wrap gap-3"><Link href="/check-in" className="ui-button bg-white text-zinc-900 hover:bg-zinc-100"><UserCheck size={17} aria-hidden="true" />Start check-in<ArrowRight size={16} aria-hidden="true" /></Link><Link href="/services/today" className="ui-button border-white/30 text-white hover:bg-white/10">View services</Link></div>
      </div>
      <div className="surface p-5 sm:p-6">
        <h2 className="text-sm font-semibold text-zinc-900">Keep your people connected</h2>
        <p className="mt-1 text-xs leading-relaxed text-zinc-500">Common tasks for your church’s daily work.</p>
        <div className="mt-4 divide-y divide-zinc-100">
          {[
            { href: "/people/new", label: "Add a member or guest", text: "Welcome someone new to your records", icon: UserPlus },
            { href: "/members", label: "Browse members", text: "Find contact details and attendance history", icon: Users },
            { href: "/follow-ups", label: "Review follow-ups", text: "See new guests and absent members", icon: Heart },
          ].map((item) => <Link key={item.href} href={item.href} className="group flex min-h-20 items-center gap-3 py-3"><span className="rounded-xl bg-zinc-100 p-2.5 text-accent"><item.icon size={18} aria-hidden="true" /></span><span className="min-w-0 flex-1"><span className="block text-sm font-medium text-zinc-800 group-hover:text-accent">{item.label}</span><span className="mt-1 block text-xs leading-relaxed text-zinc-500">{item.text}</span></span><ArrowRight size={16} aria-hidden="true" className="shrink-0 text-zinc-400" /></Link>)}
        </div>
      </div>
    </section>
  </div>;
}

export const metadata = { title: "Dashboard | Church Attendance" };
