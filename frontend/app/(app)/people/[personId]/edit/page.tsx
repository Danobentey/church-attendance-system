import PageHeader, { secondaryButton } from "../../../_components/ui/PageHeader";
import { notFound } from "next/navigation";
import Link from "next/link";
import { getProfile } from "@/app/lib/auth";
import { getPersonById } from "@/app/lib/person";
import { getMembersZoneOptions } from "@/app/lib/members";
import EditPersonForm from "./_components/EditPersonForm";

export default async function EditPersonPage({
  params,
}: {
  params: Promise<{ personId: string }>;
}) {
  const { personId } = await params;
  const profile = await getProfile();
  const person = profile ? await getPersonById(profile, personId) : null;

  if (!person) {
    notFound();
  }

  const zoneOptions = person.type === "member" ? await getMembersZoneOptions(profile!) : [];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Edit person" title={person.fullName} description="Update contact details and zone information." actions={<Link href={`/people/${personId}`} className={secondaryButton}>Back to profile</Link>} />

      <EditPersonForm
        personId={personId}
        person={person}
        zoneOptions={zoneOptions}
        canMoveZone={profile!.role !== "zonal_leader"}
      />
    </div>
  );
}

export const metadata = { title: "Edit person | Church Attendance" };
