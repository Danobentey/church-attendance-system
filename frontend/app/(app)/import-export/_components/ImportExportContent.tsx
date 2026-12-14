"use client";

import MemberCsvImport from "./MemberCsvImport";

export default function ImportExportContent({ canExportGuests, canCreateZones }: {
  canExportGuests: boolean; canCreateZones: boolean;
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <MemberCsvImport canCreateZones={canCreateZones} />

      <div className="rounded-xl border border-zinc-200 bg-white p-4">
        <h2 className="text-base font-semibold">Export records</h2>
        <div className="mt-1 text-sm text-zinc-600">
          Download data as CSV.
        </div>

        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <a
            href="/api/export/members"
            className="h-10 rounded-md bg-zinc-900 px-4 text-center text-sm font-semibold leading-10 text-white hover:bg-zinc-800"
          >
            Export members
          </a>
          <a
            href="/api/export/attendance"
            className="h-10 rounded-md bg-zinc-900 px-4 text-center text-sm font-semibold leading-10 text-white hover:bg-zinc-800"
          >
            Export attendance
          </a>
          {canExportGuests && (
            <a
              href="/api/export/guests"
              className="h-10 rounded-md bg-zinc-900 px-4 text-center text-sm font-semibold leading-10 text-white hover:bg-zinc-800 sm:col-span-2"
            >
              Export guests
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
