import { db } from "@/app/lib/db";
import { recurringServices } from "@/app/lib/db/schema";
import { getProfile } from "@/app/lib/auth";
import { getChurchConfig } from "@/app/lib/settings";
import ServicesSetupForm from "./_components/ServicesSetupForm";

export const metadata = { title: "Services Setup | Church Attendance" };

export default async function ServicesSetupPage() {
  const config = await getChurchConfig();
  const profile = await getProfile();
  const services = await db.select().from(recurringServices).orderBy(recurringServices.createdAt);

  return (
    <ServicesSetupForm
      services={services}
      defaultServiceId={config?.defaultServiceId ?? null}
      canManage={profile?.role === "admin"}
    />
  );
}
