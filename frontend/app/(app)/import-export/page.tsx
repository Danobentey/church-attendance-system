import PageHeader from "../_components/ui/PageHeader";
import { getProfile } from "@/app/lib/auth";
import ImportExportContent from "./_components/ImportExportContent";

export default async function ImportExportPage() {
  const profile = await getProfile();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Data" title="Import & export" description="Bring your member records in or download your church data." />

      <ImportExportContent canExportGuests={profile?.role !== "zonal_leader"} canCreateZones={profile?.role === "admin"} />
    </div>
  );
}

export const metadata = { title: "Import & export | Church Attendance" };
