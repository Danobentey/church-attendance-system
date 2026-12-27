import postgres from "../../backend/node_modules/postgres";
import { createClient } from "../../backend/node_modules/@supabase/supabase-js";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { migrateDatabase } from "../../backend/src/db/migrate-database";

async function main() {
  const [operation, migrationsFolder] = process.argv.slice(2);
  const target = new URL(process.env.DATABASE_URL!);
  if (target.hostname !== "127.0.0.1" || target.port !== "55322") throw new Error("Desktop helper only accepts its local database.");
  const sql = postgres(target.toString(), { max: 1, onnotice: () => {} });
  try {
    if (operation === "status") {
      const [tables] = await sql`select to_regclass('public.users') as users, to_regclass('drizzle.__drizzle_migrations') as migrations`;
      const journal = JSON.parse(await readFile(join(migrationsFolder, "meta/_journal.json"), "utf8"));
      const [count] = tables.migrations ? await sql`select count(*)::int as count from drizzle.__drizzle_migrations` : [{ count: 0 }];
      const [admin] = tables.users ? await sql`select id from public.users where role = 'admin' limit 1` : [];
      console.log(JSON.stringify({ initialized: !!tables.users, installedMigrations: count.count, expectedMigrations: journal.entries.length, needsAdmin: !admin }));
    } else if (operation === "migrate") {
      await migrateDatabase(sql, migrationsFolder);
      await sql`insert into sync_local_state(id) values(true) on conflict do nothing`;
      await sql`insert into sync_outbox(attendance_id) select id from attendance on conflict do nothing`;
      console.log(JSON.stringify({ ok: true }));
    } else if (operation === "admin") {
      let input = "";
      for await (const chunk of process.stdin) { input += chunk; if (input.length > 4096) throw new Error("Setup input too large."); }
      const { email, password } = JSON.parse(input);
      if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 255 || typeof password !== "string" || password.length < 12 || password.length > 128) {
        throw new Error("Enter a valid email and a password between 12 and 128 characters.");
      }
      await sql.begin(async transaction => {
        const tx = transaction as unknown as postgres.Sql;
        await tx`select pg_advisory_xact_lock(hashtext('desktop-first-admin'))`;
        const [existing] = await tx`select id from public.users where role = 'admin' limit 1`;
        if (existing) throw new Error("An admin already exists. Sign in using that account.");
        const auth = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
        let { data, error } = await auth.auth.admin.createUser({ email: email.trim(), password, email_confirm: true });
        if (error) {
          // Recover a partial first-run setup only after proving the existing account's password.
          const signIn = await auth.auth.signInWithPassword({ email: email.trim(), password });
          if (signIn.error || !signIn.data.user) throw new Error("Could not create the local admin. Check the details and try again.");
          data = { user: signIn.data.user }; error = null;
        }
        if (!data.user) throw new Error("Could not create local login.");
        const [profile] = await tx`select role from public.users where id=${data.user.id}`;
        if (profile && profile.role !== "admin") throw new Error("That login belongs to another account.");
        if (!profile) await tx`insert into public.users (id,email,first_name,last_name,full_name,role,status)
          values (${data.user.id},${email.trim()},'Local','Administrator','Local Administrator','admin','active')`;
      });
      console.log(JSON.stringify({ ok: true }));
    } else throw new Error("Unsupported desktop setup operation.");
  } finally { await sql.end(); }
}
main().catch(error => { console.error(error instanceof Error ? error.message : "Local database setup failed."); process.exitCode = 1; });
