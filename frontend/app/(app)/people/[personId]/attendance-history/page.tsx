import PageHeader, { primaryButton, secondaryButton } from "../../../_components/ui/PageHeader";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getProfile } from "@/app/lib/auth";
import { getPersonAttendanceHistory } from "@/app/lib/person";

export default async function AttendanceHistoryPage({
  params,
}: {
  params: Promise<{ personId: string }>;
}) {
  const { personId } = await params;
  const profile = await getProfile();
  const { person, history } = profile
    ? await getPersonAttendanceHistory(profile, personId)
    : { person: null, history: null };

  if (!person || !history) {
    notFound();
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Attendance history" title={person.fullName} description="Service attendance and recent check-ins for this person." actions={<><Link href={`/people/${personId}`} className={secondaryButton}>Back to profile</Link><a href={`/api/export/person-attendance?personId=${encodeURIComponent(personId)}`} className={primaryButton}>Export history</a></>} />

      <div className="rounded-xl border border-zinc-200 bg-white p-4">
        <div className="mb-3 grid gap-3 sm:grid-cols-3">
          <div className="rounded-lg border border-zinc-200 p-3">
            <div className="text-xs text-zinc-500">Frequency</div>
            <div className="text-sm font-semibold">{history.frequencyLabel}</div>
          </div>
          <div className="rounded-lg border border-zinc-200 p-3">
            <div className="text-xs text-zinc-500">Total attendances</div>
            <div className="text-sm font-semibold">{history.totalCount}</div>
          </div>
          <div className="rounded-lg border border-zinc-200 p-3">
            <div className="text-xs text-zinc-500">Last attended</div>
            <div className="text-sm font-semibold">{history.lastAttended ?? "—"}</div>
          </div>
        </div>

        <div className="table-scroll border border-zinc-200" tabIndex={0} role="region" aria-label="Individual attendance history">
          <table className="data-table data-table-stack"><caption className="sr-only">{person.fullName}’s attendance</caption><thead><tr><th scope="col">Date</th><th scope="col">Service</th><th scope="col">Check-in time</th></tr></thead>
            <tbody>{history.entries.length ? history.entries.map((entry, index) => <tr key={index}><td data-label="Date">{entry.date}</td><td data-label="Service">{entry.serviceName}</td><td data-label="Check-in time">{entry.checkInTime}</td></tr>) : <tr><td colSpan={3}><p className="py-8 text-center text-zinc-500">No attendance recorded yet.</p></td></tr>}</tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export const metadata = { title: "Attendance history | Church Attendance" };
