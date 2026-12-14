"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Search, UserPlus, ArrowUpRight } from "lucide-react";
import type { MemberRow } from "@/app/lib/members";
import EmptyState from "../../_components/ui/EmptyState";
import { primaryButton } from "../../_components/ui/PageHeader";

export default function MembersListClient({ members, zoneOptions, initialZoneId }: {
  members: MemberRow[]; zoneOptions: { id: string; name: string }[]; initialZoneId: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [search, setSearch] = useState("");
  const [zoneId, setZoneId] = useState(initialZoneId);
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return query ? members.filter((member) => `${member.firstName} ${member.lastName} ${member.phoneNumber} ${member.zoneIdentifier ?? ""}`.toLowerCase().includes(query)) : members;
  }, [search, members]);

  return <div className="surface overflow-hidden">
    <div className="filter-bar">
      <div className="min-w-0 flex-1 basis-60"><label htmlFor="member-search" className="field-label">Find a member</label><div className="relative"><Search size={17} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" /><input id="member-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name, phone or member ID" className="h-11 w-full rounded-lg border border-zinc-300 bg-white pl-10 pr-3" autoComplete="off" /></div></div>
      <div className="min-w-0 flex-1 basis-44 sm:max-w-56"><label htmlFor="member-zone" className="field-label">Zone</label><select id="member-zone" value={zoneId} onChange={(event) => { setZoneId(event.target.value); const params = new URLSearchParams(); if (event.target.value) params.set("zoneId", event.target.value); router.replace(params.size ? `${pathname}?${params}` : pathname, { scroll: false }); }} className="h-11 w-full rounded-lg border border-zinc-300 bg-white px-3"><option value="">All zones</option>{zoneOptions.map((zone) => <option key={zone.id} value={zone.id}>{zone.name}</option>)}</select></div>
      <p className="pb-3 text-xs text-zinc-500">{filtered.length} of {members.length} members</p>
    </div>
    {!filtered.length ? <EmptyState title="No members found" description={search || zoneId ? "Try another name, phone number, member ID, or zone." : "Add your first member to start building your church directory."} action={<Link href="/people/new" className={primaryButton}><UserPlus size={16} aria-hidden="true" />Add member</Link>} /> : <div className="table-scroll" role="region" aria-label="Member directory" tabIndex={0}>
      <table className="data-table data-table-stack">
        <caption className="sr-only">Members, contact details and last attendance</caption>
        <thead><tr><th scope="col">Member</th><th scope="col">Phone number</th><th scope="col">Last attendance</th><th scope="col"><span className="sr-only">Profile</span></th></tr></thead>
        <tbody>{filtered.map((member) => <tr key={member.id}>
          <td data-label="Member"><div className="flex items-center gap-3"><span className="avatar" aria-hidden="true">{member.firstName[0]}{member.lastName[0]}</span><div><Link href={`/people/${member.id}`}>{member.firstName} {member.lastName}</Link><p className="mt-1 text-xs text-zinc-500">{member.zoneIdentifier ?? "No member ID"}</p></div></div></td>
          <td data-label="Phone number">{member.phoneNumber || "Not provided"}</td><td data-label="Last attendance">{member.lastAttendance ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }).format(new Date(`${member.lastAttendance}T12:00:00Z`)) : "No attendance yet"}</td>
          <td data-label="Profile"><Link href={`/people/${member.id}`} className="inline-flex min-h-11 items-center gap-1.5 text-xs">View<span className="sr-only"> {member.firstName} {member.lastName}’s profile</span><ArrowUpRight size={14} aria-hidden="true" /></Link></td>
        </tr>)}</tbody>
      </table>
    </div>}
  </div>;
}
