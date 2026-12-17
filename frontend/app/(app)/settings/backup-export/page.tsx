import PageHeader, { secondaryButton } from "../../_components/ui/PageHeader";
import Link from "next/link";

export default function BackupExportSettingsPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Settings" title="Backup & export" description="Download a full copy of your church records." actions={<Link href="/settings" className={secondaryButton}>Back to settings</Link>} />

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-zinc-200 bg-white p-4">
          <div className="text-sm font-semibold">Manual backup</div>
          <div className="mt-1 text-sm text-zinc-600">
            Download your people, zones, services, schedules, attendance, and settings in one JSON file.
          </div>
          <a
            href="/api/backup"
            className="mt-4 inline-block h-10 w-full rounded-md bg-zinc-900 px-4 text-center text-sm font-semibold leading-10 text-white hover:bg-zinc-800"
          >
            Create backup
          </a>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-4">
          <div className="text-sm font-semibold">Auto-backup schedule</div>
          <div className="mt-1 text-sm text-zinc-600">
            Automatic backups are not enabled. Create a manual backup whenever you need a copy of your latest records.
          </div>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-4 lg:col-span-2">
          <div className="text-sm font-semibold">Download backups</div>
          <div className="mt-1 text-sm text-zinc-600">
            Use the &quot;Create backup&quot; button above to download a full JSON snapshot.
          </div>
        </div>
      </div>
    </div>
  );
}

export const metadata = { title: "Backup & export | Church Attendance" };
