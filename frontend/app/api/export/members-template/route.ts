import { getProfile } from "@/app/lib/auth";
import { MEMBER_CSV_HEADER } from "@/app/lib/member-import";

export async function GET() {
  const profile = await getProfile();
  if (!profile) {
    return new Response("Unauthorized", { status: 401 });
  }
  if (profile.role !== "admin" && profile.role !== "secretariat") {
    return new Response("Forbidden", { status: 403 });
  }

  const header = `${MEMBER_CSV_HEADER}\n`;
  return new Response(header, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="members-import-template.csv"',
    },
  });
}
