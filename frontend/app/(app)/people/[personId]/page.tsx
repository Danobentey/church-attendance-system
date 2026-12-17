import Link from "next/link";
import { notFound } from "next/navigation";
import { Phone, Mail, MapPin, CalendarDays, Pencil, ArrowLeft } from "lucide-react";
import { getProfile } from "@/app/lib/auth";
import { getPersonById } from "@/app/lib/person";
import PageHeader, { primaryButton, secondaryButton } from "../../_components/ui/PageHeader";

export default async function PersonProfilePage({ params }: { params: Promise<{ personId: string }> }) {
  const { personId } = await params;
  const profile = await getProfile();
  const person = profile ? await getPersonById(profile, personId) : null;
  if (!person) notFound();
  return <div className="space-y-6">
    <PageHeader eyebrow={person.type === "member" ? "Member profile" : "Guest profile"} title={person.fullName} description="Contact details and attendance at a glance." actions={<><Link href="/members" className={secondaryButton}><ArrowLeft size={15} aria-hidden="true" />Members</Link><Link href={`/people/${personId}/edit`} className={primaryButton}><Pencil size={15} aria-hidden="true" />Edit profile</Link></>} />
    <section className="surface p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-5 border-b border-zinc-200 pb-6"><div className="flex items-center gap-4"><span className="avatar !h-16 !w-16 !rounded-2xl !text-xl" aria-hidden="true">{person.firstName[0]}{person.lastName[0]}</span><div><h2 className="font-semibold">{person.fullName}</h2><p className="mt-1 text-xs text-zinc-500">{person.zoneIdentifier ?? (person.type === "guest" ? "Guest record" : "Member record")}</p><span className="data-badge mt-2">{person.type === "guest" ? "Guest" : person.status === "active" ? "Active member" : "Inactive member"}</span></div></div><div className="flex flex-wrap gap-2"><Link href={`/people/${personId}/attendance-history`} className={secondaryButton}><CalendarDays size={15} aria-hidden="true" />Attendance history</Link><Link href={`/people/${personId}/notes`} className={secondaryButton}>Notes</Link></div></div>
      <dl className="mt-6 grid gap-6 sm:grid-cols-2">{[
        { label: "Phone number", icon: Phone, value: person.phoneNumber ? <a href={`tel:${person.phoneNumber}`} className="hover:underline">{person.phoneNumber}</a> : "Not provided" },
        { label: "Email address", icon: Mail, value: person.email ? <a href={`mailto:${person.email}`} className="break-all hover:underline">{person.email}</a> : "Not provided" },
        { label: "Zone", icon: MapPin, value: person.zoneName ?? "Not assigned" },
        { label: "Last attendance", icon: CalendarDays, value: person.lastAttendance ?? "No attendance yet" },
      ].map((item) => <div key={item.label}><dt className="flex items-center gap-2 text-xs font-medium text-zinc-500"><item.icon size={14} aria-hidden="true" />{item.label}</dt><dd className="mt-2 text-sm font-medium text-zinc-800">{item.value}</dd></div>)}{person.congregation && <div><dt className="text-xs font-medium text-zinc-500">Congregation</dt><dd className="mt-2 text-sm">{person.congregation}</dd></div>}</dl>
    </section>
  </div>;
}

export const metadata = { title: "Person profile | Church Attendance" };
