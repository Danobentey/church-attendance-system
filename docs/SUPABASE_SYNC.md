# Direct Supabase synchronization

Desktop 0.2 synchronizes directly with **Supabase Auth and PostgREST RPC**. Vercel is not in the sync path. The hosted Next.js dashboard can be repaired separately. No PostgreSQL password or service-role key is installed on a desktop.

## Enable production

1. Take a production database backup. Check the hosted project and migration history before changing it. Existing application migrations through `0011_zonal_fellowship_hosts` must be applied first; do not replay old migrations over an existing schema.
2. Apply pending migrations with the existing backend migration runner, using a securely supplied production connection string. `0012_desktop_sync.sql` adds queues, device records, receipts, and an ordered attendance feed. `0013_supabase_sync_rpc.sql` installs the protected RPC functions and public-key configuration field. Existing member and attendance rows are preserved.
3. If production already has migration 0011 recorded, an alternative is the generated, atomic [SQL Editor installation script](sql/enable-supabase-sync.sql). It checks prerequisites, installs both new migrations, and records their hashes in the existing Drizzle ledger. It refuses unsupported or partly installed states rather than guessing. Paste the complete file into the **production project's Supabase SQL Editor**, review it, then run it.
4. Confirm that a real Supabase Auth user has a matching `public.users` row with `role = 'admin'` and `status = 'active'`. Sync pairing checks the verified Auth user ID, not an email supplied by the computer.
5. Install desktop 0.2. Sign into its **local** admin account. Open **Settings → Production sync → Connect to production**. Enter the production Supabase project URL, **publishable or anon public key**, a computer name, and the production admin's email/password. Secret and service-role keys are rejected. The password is used once and never saved.
6. Select **Sync now**. Review pending work and conflicts. While the app is open, automatic sync retries every minute. Closing it preserves pending work for next launch. No initial internet connection is needed after local setup until you choose to pair/sync.

A desktop database cannot switch to a different Supabase project after linking: that could mix two churches' records. Use a separate installation for another project. `SYNC_SUPABASE_URL` can optionally pin the permitted production project URL in the desktop build environment; otherwise the admin enters it during pairing.

## What synchronizes

- Members and guest contact records; zones; recurring schedules; dated services; church profile/settings.
- New member and guest attendance, including host-zone and home-zone snapshots.
- Edits and allowed deletions to the reference records above, with optimistic conflict detection. Database foreign keys continue to protect attendance history.
- Production attendance downloads incrementally in pages of 500, using a durable checkpoint. Imports and the checkpoint commit together. The feed allocates IDs under a transaction lock so simultaneous commits cannot skip attendance.

Staff credentials, staff permissions, private Auth records, local pairing secrets, and general audit logs are **not** copied between installations. Each computer has its own staff login. Attendance uploads are attributed in production to the authorizing admin; sync receipts identify the originating device, operation, capture time, and receipt time. Downloaded attendance uses the local pairing admin as its local recorder; production retains its authoritative recorder and device provenance.

Attendance synchronization is append-only in this release. Existing attendance corrections/deletions are not mirrored. Reference snapshots support up to 10,000 records per table; larger snapshots fail visibly before replacing local reference data. Attendance uses paged downloads and has no 10,000-record total limit.

## Conflict and duplicate rules

Every local insert/update/delete is captured by a database trigger in the same transaction as the edit. The operation includes its previous version; production refuses to overwrite a different current version. An admin can inspect both versions and choose **Use production version** or **Keep this computer's version**. Choosing production discards outstanding local changes for that record. Choosing local explicitly rebases the latest local version and checks again against production on upload. Invalid foreign keys and duplicate unique fields remain reviewable conflicts.

Attendance is queued transactionally. Stable operation IDs and production receipts make lost acknowledgements safe to retry. Existing event/member and event/guest uniqueness constraints prevent two computers from creating duplicate attendance for the same person/service. Independently created guest records with different IDs are not automatically merged by name; review duplicate people rather than guessing identity.

Only exact unique keys reconcile pre-existing local zones/schedules during the first download. Members use their production UUIDs; overlapping independently assigned member identifiers stop sync for manual reconciliation. Names are not used for fuzzy member matching. Existing unrelated local records remain local and are queued for upload; uniqueness conflicts require admin review. Local login accounts are never overwritten by downloaded members.

## Security and revocation

RPC functions are the only device-accessible sync surface. Sync tables have RLS enabled with no browser read/write policies. Private helpers have no `anon` or `authenticated` execution grants. Pairing/revocation require an active admin Auth session; each exchange verifies a random device token against its stored SHA-256 hash and rechecks the owner's active admin role. Device tokens are limited to the approved record types; staff identities cannot be changed through sync.

On a deployed web app, **Settings → Production sync** lists the current admin's paired devices and can revoke them using Supabase RPC directly. It does not require a custom Next.js sync API. Alternatively, an authorized database administrator can revoke a device in the Supabase SQL Editor:

```sql
select id, name, owner_id, created_at, revoked_at from public.sync_devices;
-- Use the reviewed device ID:
update public.sync_devices set revoked_at = now() where id = 'DEVICE_UUID';
```

Pausing local sync retains the queue and does not revoke its production credential. Revocation stops future exchanges; already received production data remain on the computer. Backups of the local database include private pairing credentials and church data; protect them accordingly.

## Verification

`node --import ./backend/node_modules/tsx/dist/loader.mjs desktop/scripts/smoke-sync.ts` creates one disposable Docker container with independent cloud/local databases and executes the actual SQL RPCs under `authenticated` and `anon` roles. It checks first download, offline edits/new records, guest attendance, deletes, dropped acknowledgements, duplicate attendance across devices, both conflict resolutions, staff protection, and revocation. It removes only its test container.

Production activation requires its migration and a real admin pairing test. Local tests do not claim that production has been changed or verified.
