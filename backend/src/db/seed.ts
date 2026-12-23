import "dotenv/config";
import { eq } from "drizzle-orm";
import { db } from "./index";
import { zones, users } from "./schema";
import { createLoginableUser, createMember } from "../lib/auth";
import { createAdminClient } from "../lib/supabase";

async function seed() {
  const adminEmail = process.env.SEED_ADMIN_EMAIL;
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  if (!adminEmail || !adminPassword) {
    throw new Error("SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD must be set");
  }

  console.log("Seeding database...");

  // Normal setup creates only the admin; demo fixtures require an explicit opt-in.
  const seedDemoData = process.env.SEED_DEMO_DATA === "true";
  // Seed test zones only when explicitly requested.
  if (seedDemoData) {
    await db
      .insert(zones)
      .values([
        { name: "Egbeda", abbreviation: "EGB" },
        { name: "Ikeja", abbreviation: "IKJ" },
        { name: "Surulere", abbreviation: "SRL" },
      ])
      .onConflictDoNothing();
  }

  const zoneRows = await db.select({ id: zones.id, name: zones.name }).from(zones);
  console.log(`Zones available: ${zoneRows.length}`);

  const egbeda = zoneRows.find((z) => z.name === "Egbeda")?.id;
  const ikeja = zoneRows.find((z) => z.name === "Ikeja")?.id;

  const [existingAdmin] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, adminEmail))
    .limit(1);

  if (existingAdmin) {
    console.log("Admin already exists, skipping.");
  } else {
    try {
      await createLoginableUser(adminEmail, adminPassword, "admin", {
        firstName: "System",
        lastName: "Admin",
        phoneNumber: "08000000000",
      });
      console.log(`Seeded admin user (${adminEmail})`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes("already") || msg.includes("exists") || msg.includes("registered")) {
        const supabase = createAdminClient();
        const { data } = await supabase.auth.admin.listUsers({ perPage: 1000 });
        const authUser = data.users.find((u) => u.email === adminEmail);
        if (authUser) {
          await db.insert(users).values({
            id: authUser.id,
            email: adminEmail,
            phoneNumber: "08000000000",
            firstName: "System",
            lastName: "Admin",
            role: "admin",
            status: "active",
          });
          console.log("Linked existing Auth admin to public.users.");
        } else {
          console.log("Admin already exists in Auth but could not link; delete the auth user and re-run seed if needed.");
        }
      } else {
        throw err;
      }
    }
  }

  // Seed sample members (no login)
  const existingMembers = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.role, "member"));

  if (seedDemoData && existingMembers.length === 0 && egbeda && ikeja) {
    await createMember({
      firstName: "John",
      lastName: "Doe",
      phoneNumber: "08011111111",
      zoneId: egbeda,
    });
    await createMember({
      firstName: "Jane",
      lastName: "Smith",
      phoneNumber: "08022222222",
      zoneId: egbeda,
    });
    await createMember({
      firstName: "Chidi",
      lastName: "Okeke",
      phoneNumber: "08033333333",
      zoneId: ikeja,
    });
    console.log("Seeded 3 sample members.");
  } else {
    console.log(seedDemoData ? "Members already exist or demo zones missing, skipping member seed." : "Demo members disabled. Import real membership data separately.");
  }

  console.log("Seeding completed.");
  process.exit(0);
}

seed().catch((err) => {
  console.error("Seeding failed:", err);
  process.exit(1);
});
