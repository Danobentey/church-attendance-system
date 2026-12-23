import type postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { initializeServices } from "./initialize-services";
import { prepareLegacyAttendance } from "./prepare-legacy-attendance";

/** Ordered upgrade for fresh, legacy and already-upgraded recurring-service databases. */
export async function migrateDatabase(client: postgres.Sql, migrationsFolder: string) {
  await prepareLegacyAttendance(client);
  await migrate(drizzle(client), { migrationsFolder });
  await initializeServices(client);
  await client`drop index if exists public.legacy_guest_uniqueness_guard`;
}
