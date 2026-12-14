import postgres from "postgres";
import "dotenv/config";
import { migrateDatabase } from "./migrate-database";

async function runMigrations() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL environment variable is not set");
  }

  const migrationClient = postgres(process.env.DATABASE_URL, { max: 1 });

  console.log("Running migrations...");

  await migrateDatabase(migrationClient, "./drizzle");

  console.log("Migrations and recurring-service upgrade completed successfully.");

  await migrationClient.end();
  process.exit(0);
}

runMigrations().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
