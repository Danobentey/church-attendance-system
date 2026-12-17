import PageHeader, { secondaryButton } from "../../_components/ui/PageHeader";
import Link from "next/link";
import { getChurchConfig } from "@/app/lib/settings";
import ChurchProfileForm from "./_components/ChurchProfileForm";

export default async function ChurchProfileSettingsPage() {
  const config = await getChurchConfig();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Settings" title="Church profile" description="Keep your church details and contact information up to date." actions={<Link href="/settings" className={secondaryButton}>Back to settings</Link>} />

      <ChurchProfileForm initialConfig={config} />
    </div>
  );
}

export const metadata = { title: "Church profile | Church Attendance" };
