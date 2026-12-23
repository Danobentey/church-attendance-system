import PageHeader, { primaryButton } from "../_components/ui/PageHeader";
import { churchDate, shiftDate } from "@/app/lib/church-date";
import Link from "next/link";
import { getProfile } from "@/app/lib/auth";
import { getAttendanceLog } from "@/app/lib/attendance-log";
import { getEventsInDateRange } from "@/app/lib/events";

function todayIso(): string {
  return churchDate();
}

function weekAgoIso(): string {
  return shiftDate(churchDate(), -7);
}

export default async function AttendanceLogPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const profile = await getProfile();
  const params = await searchParams;

  const dateTo = (params.dateTo as string) || todayIso();
  const dateFrom = (params.dateFrom as string) || weekAgoIso();
  const eventId = (params.eventId as string) || "";
  const type = (params.type as string) || "";
  const search = (params.search as string) || "";

  const [rows, eventOptions] =
    profile ?
      await Promise.all([
        getAttendanceLog(profile, {
          dateFrom,
          dateTo,
          eventId: eventId || null,
          type:
            type === "member" ? "member" : type === "guest" ? "guest" : null,
          search: search || null,
        }),
        getEventsInDateRange(dateFrom, dateTo),
      ])
    : [[], []];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Insights" title="Attendance log" description="Find attendance records by date, service, and person." actions={<a
          href={`/api/attendance-log/export?${new URLSearchParams({
            dateFrom,
            dateTo,
            ...(eventId && { eventId }),
            ...(type && { type }),
            ...(search && { search }),
          }).toString()}`}
          className={primaryButton}
        >
          Export (CSV)
        </a>} />

      <div className="rounded-xl border border-zinc-200 bg-white p-4">
        <form method="get" action="/attendance-log" className="grid gap-3 lg:grid-cols-4">
          <div className="flex flex-col gap-1">
            <label htmlFor="dateFrom" className="text-xs font-medium text-zinc-600">
              From date
            </label>
            <input
              id="dateFrom"
              name="dateFrom"
              type="date"
              defaultValue={dateFrom}
              className="h-10 w-full rounded-md border border-zinc-300 px-3 text-sm outline-none focus:border-zinc-900"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="dateTo" className="text-xs font-medium text-zinc-600">
              To date
            </label>
            <input
              id="dateTo"
              name="dateTo"
              type="date"
              defaultValue={dateTo}
              className="h-10 w-full rounded-md border border-zinc-300 px-3 text-sm outline-none focus:border-zinc-900"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="eventId" className="text-xs font-medium text-zinc-600">
              Service
            </label>
            <select
              id="eventId"
              name="eventId"
              defaultValue={eventId}
              className="h-10 w-full rounded-md border border-zinc-300 bg-white px-3 text-sm"
            >
              <option value="">All services</option>
              {eventOptions.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name} ({e.date})
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="type" className="text-xs font-medium text-zinc-600">
              Type
            </label>
            <select
              id="type"
              name="type"
              defaultValue={type}
              className="h-10 w-full rounded-md border border-zinc-300 bg-white px-3 text-sm"
            >
              <option value="">All</option>
              <option value="member">Members</option>
              <option value="guest">Guests</option>
            </select>
          </div>
          <div className="flex flex-col gap-1 lg:col-span-3">
            <label htmlFor="search" className="text-xs font-medium text-zinc-600">
              Search by name
            </label>
            <input
              id="search"
              name="search"
              type="search"
              defaultValue={search}
              placeholder="Search by name"
              className="h-10 w-full rounded-md border border-zinc-300 px-3 text-sm outline-none focus:border-zinc-900"
            />
          </div>
          <div>
            <button
              type="submit"
              className="h-10 rounded-md bg-zinc-900 px-4 text-sm font-semibold text-white hover:bg-zinc-800"
            >
              Apply filters
            </button>
          </div>
        </form>

        <div className="table-scroll mt-5 border border-zinc-200" tabIndex={0} role="region" aria-label="Attendance records">
          <table className="data-table data-table-stack">
            <caption className="sr-only">Attendance records for the selected date range</caption>
            <thead><tr><th scope="col">Person</th><th scope="col">Type</th><th scope="col">Service</th><th scope="col">Check-in</th></tr></thead>
            <tbody>{rows.length ? rows.map((row) => <tr key={row.id}>
              <td data-label="Person"><Link href={`/people/${row.personId}`}>{row.name}</Link>{row.homeZoneName && <p className="mt-1 text-xs text-zinc-500">Home zone: {row.homeZoneName}</p>}</td>
              <td data-label="Type"><span className={`data-badge ${row.type === "Guest" ? "data-badge-neutral" : ""}`}>{row.type}</span></td>
              <td data-label="Service">{row.service}</td><td data-label="Check-in"><time dateTime={row.eventDate}>{row.eventDate}</time><span className="ml-2 text-xs text-zinc-500">{row.checkInTime}</span></td>
            </tr>) : <tr><td colSpan={4}><p className="py-8 text-center text-zinc-500">No attendance matches these filters. Try a different date or service.</p></td></tr>}</tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
