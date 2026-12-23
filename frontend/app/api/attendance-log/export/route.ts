import { NextRequest } from "next/server";
import { getProfile } from "@/app/lib/auth";
import { getAttendanceLog } from "@/app/lib/attendance-log";
import { logAuditEvent } from "@/app/lib/audit";
import { csvCell } from "@/app/lib/csv";

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function weekAgoIso(): string {
  const d = new Date();
  d.setDate(d.getDate() - 7);
  return d.toISOString().slice(0, 10);
}

export async function GET(request: NextRequest) {
  const profile = await getProfile();
  if (!profile) {
    return new Response("Unauthorized", { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const dateTo = searchParams.get("dateTo") || todayIso();
  const dateFrom = searchParams.get("dateFrom") || weekAgoIso();
  const eventId = searchParams.get("eventId") || "";
  const type = searchParams.get("type") || "";
  const search = searchParams.get("search") || "";

  const rows = await getAttendanceLog(profile, {
    dateFrom,
    dateTo,
    eventId: eventId || null,
    type: type === "member" ? "member" : type === "guest" ? "guest" : null,
    search: search || null,
  });

  await logAuditEvent(profile.id, "export", { targetType: "attendance_log", metadata: { dateFrom, dateTo } });
  const header = "Name,Type,Service,Date,Check-in time,Host zone,Home zone\n";
  const body = rows
    .map(
      (r) =>
        `${csvCell(r.name)},${r.type},${csvCell(r.service)},${r.eventDate},${r.checkInTime},${csvCell(r.hostZoneName)},${csvCell(r.homeZoneName)}`
    )
    .join("\n");
  const csv = header + body;

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="attendance-log-${dateFrom}-${dateTo}.csv"`,
    },
  });
}
