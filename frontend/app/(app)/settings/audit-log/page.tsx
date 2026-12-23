import PageHeader, { secondaryButton } from "../../_components/ui/PageHeader";
import { churchDate, shiftDate } from "@/app/lib/church-date";
import Link from "next/link";
import { getProfile } from "@/app/lib/auth";
import { getAuditLog } from "@/app/lib/audit";
import type { AuditAction } from "@/app/lib/audit";

function defaultDateFrom(): string {
  return shiftDate(churchDate(), -30);
}
function defaultDateTo(): string {
  return churchDate();
}

type Props = {
  searchParams: Promise<{ dateFrom?: string; dateTo?: string; action?: string }>;
};

export default async function AuditLogPage({ searchParams }: Props) {
  const params = await searchParams;
  const profile = await getProfile();
  const dateFrom = params.dateFrom ?? defaultDateFrom();
  const dateTo = params.dateTo ?? defaultDateTo();
  const action = params.action as AuditAction | undefined;

  const rows = profile ? await getAuditLog(profile, { dateFrom, dateTo, action }) : [];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Settings" title="Audit log" description="A read-only record of activity in your workspace." actions={<Link href="/settings" className={secondaryButton}>Back to settings</Link>} />

      <div className="rounded-xl border border-zinc-200 bg-white p-4">
        <form method="get" action="/settings/audit-log" className="grid gap-3 lg:grid-cols-4">
          <div className="flex flex-col gap-1">
            <label htmlFor="dateFrom" className="text-xs font-medium text-zinc-600">From</label>
            <input
              id="dateFrom"
              name="dateFrom"
              type="date"
              defaultValue={dateFrom}
              className="h-10 rounded-md border border-zinc-300 px-3 text-sm"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="dateTo" className="text-xs font-medium text-zinc-600">To</label>
            <input
              id="dateTo"
              name="dateTo"
              type="date"
              defaultValue={dateTo}
              className="h-10 rounded-md border border-zinc-300 px-3 text-sm"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="action" className="text-xs font-medium text-zinc-600">Action</label>
            <select
              id="action"
              name="action"
              defaultValue={action ?? ""}
              className="h-10 rounded-md border border-zinc-300 bg-white px-3 text-sm"
            >
              <option value="">All</option>
              <option value="login">Login</option>
              <option value="check_in">Check-in</option>
              <option value="member_created">Member created</option>
              <option value="member_updated">Member updated</option>
              <option value="guest_created">Guest created</option>
              <option value="zone_created">Zone created</option>
              <option value="event_created">Event created</option>
              <option value="export">Export</option>
              <option value="user_created">User created</option>
              <option value="user_deactivated">User deactivated</option>
            </select>
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              className="h-10 rounded-md bg-zinc-900 px-4 text-sm font-semibold text-white hover:bg-zinc-800"
            >
              Apply
            </button>
          </div>
        </form>

        <div className="table-scroll mt-5 border border-zinc-200" tabIndex={0} role="region" aria-label="Staff activity">
          <table className="data-table data-table-stack"><caption className="sr-only">Staff activity in the selected date range</caption>
            <thead><tr><th scope="col">Action</th><th scope="col">Staff member</th><th scope="col">Date & time</th><th scope="col">IP address</th></tr></thead>
            <tbody>{rows.length ? rows.map((row) => <tr key={row.id}>
              <td data-label="Action"><span className="data-badge data-badge-neutral">{row.action.replaceAll("_", " ")}</span></td>
              <td data-label="Staff member">{row.userDisplay ?? "Unknown user"}</td>
              <td data-label="Date & time">{row.createdAt ? new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" }).format(new Date(row.createdAt)) : "—"}</td>
              <td data-label="IP address" className="font-mono text-xs">{row.ipAddress ?? "Not recorded"}</td>
            </tr>) : <tr><td colSpan={4}><p className="py-8 text-center text-zinc-500">No activity in this period.</p></td></tr>}</tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export const metadata = { title: "Audit log | Church Attendance" };
