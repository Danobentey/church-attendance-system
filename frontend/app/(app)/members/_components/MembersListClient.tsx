"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Search, UserPlus, ArrowUpRight, RotateCcw } from "lucide-react";
import { attendanceFilterOptions, defaultMemberFilters, memberFilterQuery, memberSortOptions, selectDirectoryMembers, type MemberFilters, type MemberRow } from "@/app/lib/member-directory";
import EmptyState from "../../_components/ui/EmptyState";
import { primaryButton, secondaryButton } from "../../_components/ui/PageHeader";

const control = "h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm";
const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Lagos" });
export default function MembersListClient({ members, zoneOptions, initialFilters, today }: {
  members: MemberRow[]; zoneOptions: { id: string; name: string }[]; initialFilters: MemberFilters; today: string;
}) {
  const [filters, setFilters] = useState(initialFilters);
  const visible = useMemo(() => selectDirectoryMembers(members, filters, today), [members, filters, today]);
  const zoneCount = new Set(visible.map(member => member.zoneId)).size;
  const sortLabel = memberSortOptions.find(option => option.value === filters.sort)!.label;
  const [announcement, setAnnouncement] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setAnnouncement(`${visible.length} members in ${zoneCount} zones. Sorted within each zone by ${sortLabel}.`), 300);
    return () => clearTimeout(timer);
  }, [visible.length, zoneCount, sortLabel]);

  function update(next: MemberFilters) {
    setFilters(next);
    const query = memberFilterQuery(next, window.location.search);
    // Native history keeps filters shareable without refetching the entire scoped directory.
    window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`);
  }
  function clearFilters() {
    update({ ...defaultMemberFilters });
    document.getElementById("member-search")?.focus();
  }
  const hasFilters = Boolean(filters.search || filters.zoneId || filters.status !== "all" || filters.attendance !== "all");
  return <div className="surface member-directory overflow-hidden">
    <div className="filter-bar">
      <div className="min-w-0 flex-1 basis-64"><label htmlFor="member-search" className="field-label">Find a member</label><div className="relative"><Search size={17} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" /><input id="member-search" type="search" value={filters.search} onChange={event => update({ ...filters, search: event.target.value })} placeholder="Name, phone or member ID" className={`${control} pl-10`} autoComplete="off" aria-controls="member-directory-results" /></div></div>
      <div className="min-w-0 flex-1 basis-44"><label htmlFor="member-zone" className="field-label">Zone</label><select id="member-zone" value={filters.zoneId} onChange={event => update({ ...filters, zoneId: event.target.value })} className={control} aria-controls="member-directory-results"><option value="">All available zones</option>{zoneOptions.map(zone => <option key={zone.id} value={zone.id}>{zone.name}</option>)}{members.some(member => member.zoneId === null) && <option value="unassigned">No zone assigned</option>}</select></div>
      <div className="min-w-0 flex-1 basis-36"><label htmlFor="member-status" className="field-label">Status</label><select id="member-status" value={filters.status} onChange={event => update({ ...filters, status: event.target.value as MemberFilters['status'] })} className={control} aria-controls="member-directory-results"><option value="all">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option></select></div>
      <div className="min-w-0 flex-1 basis-56"><label htmlFor="member-attendance" className="field-label">Attendance</label><select id="member-attendance" value={filters.attendance} onChange={event => update({ ...filters, attendance: event.target.value as MemberFilters['attendance'] })} className={control} aria-controls="member-directory-results">{attendanceFilterOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></div>
      <div className="min-w-0 flex-1 basis-48"><label htmlFor="member-sort" className="field-label">Sort names within each zone</label><select id="member-sort" value={filters.sort} onChange={event => update({ ...filters, sort: event.target.value as MemberFilters['sort'] })} className={control} aria-controls="member-directory-results">{memberSortOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></div>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-5 py-3">
      <div><p className="text-sm font-medium text-zinc-700">{visible.length} of {members.length} members · {zoneCount} {zoneCount === 1 ? "zone" : "zones"}</p><p id="member-numbering-help" className="mt-1 text-xs text-zinc-500">Grouped by zone. S/N restarts at 1 in each zone and updates with filters and sorting.</p></div>
      <button type="button" className={secondaryButton} onClick={clearFilters}><RotateCcw size={15} aria-hidden="true" />Clear filters</button>
    </div>
    <p role="status" aria-atomic="true" className="sr-only">{announcement}</p>
    <div id="member-directory-results">{!visible.length ? <EmptyState title="No members found" description={hasFilters ? "Try another search or clear the zone, status and attendance filters." : "Add your first member to start building your church directory."} action={hasFilters ? <button type="button" className={primaryButton} onClick={clearFilters}>Clear filters</button> : <Link href="/people/new" className={primaryButton}><UserPlus size={16} aria-hidden="true" />Add member</Link>} /> : <div className="table-scroll" role="region" aria-labelledby="member-directory-caption" tabIndex={0}>
      <table id="member-directory-table" className="data-table data-table-stack member-directory-table" aria-describedby="member-numbering-help">
        <caption id="member-directory-caption" className="sr-only">Member directory, grouped by zone. {sortLabel} within each zone.</caption>
        <thead><tr><th scope="col"><abbr title="Serial number">S/N</abbr></th><th scope="col">Member</th><th scope="col">Zone</th><th scope="col">Status</th><th scope="col">Phone number</th><th scope="col">Last attendance</th><th scope="col"><span className="sr-only">Profile</span></th></tr></thead>
        <tbody>{visible.map(member => <tr key={member.id}>
          <td data-label="S/N" className="tabular-nums text-zinc-500">{member.serialNumber}</td>
          <td data-label="Member"><div className="flex items-center gap-3"><span className="avatar shrink-0" aria-hidden="true">{member.firstName[0]}{member.lastName[0]}</span><div><Link href={`/people/${member.id}`}>{member.fullName}</Link><p className="mt-1 text-xs text-zinc-500">{member.zoneIdentifier ?? "No member ID"}</p></div></div></td>
          <td data-label="Zone">{member.zoneName || "No zone assigned"}</td>
          <td data-label="Status"><span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${member.status === "active" ? "bg-zinc-100 text-zinc-800" : "border border-zinc-300 text-zinc-500"}`}>{member.status === "active" ? "Active" : "Inactive"}</span></td>
          <td data-label="Phone number">{member.phoneNumber || "Not provided"}</td>
          <td data-label="Last attendance">{member.lastAttendance ? <time dateTime={member.lastAttendance}>{dateFormat.format(new Date(`${member.lastAttendance}T12:00:00Z`))}</time> : "No attendance yet"}</td>
          <td data-label="Profile"><Link href={`/people/${member.id}`} className="inline-flex min-h-11 items-center gap-1.5 text-xs">View<span className="sr-only"> {member.fullName}’s profile</span><ArrowUpRight size={14} aria-hidden="true" /></Link></td>
        </tr>)}</tbody>
      </table>
    </div>}</div>
  </div>;
}
