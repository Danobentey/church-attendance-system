import PageHeader, { primaryButton } from "../_components/ui/PageHeader";
import Link from "next/link";
import { getProfile } from "@/app/lib/auth";
import { getMembers, getMembersZoneOptions } from "@/app/lib/members";
import MembersListClient from "./_components/MembersListClient";
import { parseMemberFilters, type MemberQuery } from "@/app/lib/member-directory";
import { churchDate } from "@/app/lib/church-date";
import { UserPlus } from "lucide-react";

type Props = {
  searchParams: Promise<MemberQuery>;
};

export default async function MemberListPage({ searchParams }: Props) {
  const params = await searchParams;
  const profile = await getProfile();
  const [members, zoneOptions] = await Promise.all([
    getMembers(profile),
    getMembersZoneOptions(profile),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="People" title="Members" description="Find people, contact details, and their attendance history." actions={<Link href="/people/new" className={primaryButton}><UserPlus size={16} aria-hidden="true" />Add member</Link>} />

      <MembersListClient
        members={members}
        zoneOptions={zoneOptions}
        initialFilters={parseMemberFilters(params, zoneOptions.map(zone => zone.id))}
        today={churchDate()}
      />
    </div>
  );
}

export const metadata = { title: "Members | Church Attendance" };
