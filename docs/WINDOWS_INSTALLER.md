# Windows local installer

The desktop package runs the current attendance app independently on each Windows computer. Version 0.2 supports opt-in direct Supabase synchronization. Records save locally first. See [Supabase sync setup](SUPABASE_SYNC.md) for production migration, pairing, offline queues, and conflict handling.

## Install and use

1. Install Docker Desktop using its official Windows guide and start it in Linux-container mode. Windows must meet Docker Desktop's supported prerequisites. The installer does not silently install Docker or accept its terms.
2. Run `COC-Ikeja-Attendance-0.3.0-Setup.exe`. It installs for the current Windows user and creates Start menu/desktop shortcuts.
3. Open **COC Ikeja Attendance**, then choose **Start / retry setup**. First setup downloads the pinned database, authentication, and gateway container images, so it needs internet. Later starts use the existing images and local database.
4. Create a local admin with an email and a 12–128 character password. This is a separate local account, not a copy of the hosted credentials. Setup never resets an existing admin password.
5. Choose **Open attendance app**, sign in, and import the real membership CSV. The installer includes no member records, project `.env` files, or demo zones.
6. Optionally pair through **Settings → Production sync** after the production Supabase migration. Internet is needed for sync; offline records remain queued.
7. Use Check-in or Tablet mode normally. This version is accessible only on the computer itself; it does not expose the database or app over the network.

The first release is unsigned unless a release signing certificate is supplied during packaging. Windows identifies the publisher accordingly. Test the installer on a supported Windows machine before operational rollout.

## Data, backups, updates, and uninstalling

- Installation settings, local secrets, logs, stack definitions, and SQL backups live under `%LOCALAPPDATA%\COCIkejaAttendance` on Windows. Do not share `installation.json`; it contains this installation's credentials.
- PostgreSQL data live in a persistent Docker volume scoped to the installation UUID. Every installation generates different credentials and a different volume name.
- **Application → Local setup and backups** opens the setup/backup screen. **Back up local database** creates a full SQL backup, including local Auth records, and opens the backup folder. These files contain private church/account data.
- Keep a protected copy of both `installation.json` and the database backup. Restoring to another computer requires a database administrator to restore the installation settings, database, and authentication state together. An unattended restore/reset button is deliberately not included.
- Before applying newer schema migrations to an existing database, the launcher automatically creates a backup. It refuses to run an older app against a newer migration ledger.
- Closing the application stops its Next.js process and its own containers. It does not stop Docker Desktop, remove volumes, or affect the development Supabase project.
- Updating/reinstalling the app preserves its separate data directory and Docker volume. Uninstalling the app also leaves local data intact. Removing Docker volumes or resetting Docker Desktop separately can delete database data; retain backups.

## Architecture

- Electron provides the desktop window and an isolated first-run setup screen. Normal application pages do not receive the privileged setup IPC bridge.
- Next.js is built with `DESKTOP_BUILD=1` and `output: standalone`. The Windows build bundles a Windows Node runtime and Windows-native dependencies; Node/npm are not prerequisites on the user's computer.
- Local PostgreSQL and Supabase Auth (GoTrue) run behind a small local gateway. This is the minimum stack used by the current application, not the complete Supabase dashboard/storage/realtime platform. Password login and staff account creation work locally; email delivery, social login, and cloud services are not configured.
- App/API/database ports are bound to loopback only: `3417`, `55321`, and `55322`. The existing development stack on `54321`/`54322` remains separate.
- Public Supabase configuration is injected into the page at request time. Private database/service-role/JWT secrets are generated per installation and are never included in browser configuration or build artifacts.
- The existing Drizzle migration runner creates/upgrades tables and service schedules. Seeding demo members is never run.

## Build on Windows

Use Node **22.23.4**, matching the packaging workflow:

```powershell
npm --prefix backend ci
npm --prefix frontend ci
npm --prefix desktop ci
npm --prefix desktop test
npm --prefix desktop run dist:win
```

The resulting installer is in `desktop/dist/`. Build on Windows so the bundled Node executable and Next.js native dependencies match Windows. Do not copy a macOS build into a Windows installer.

The **Windows desktop installer** GitHub Actions workflow runs on a Windows runner. It is available manually and runs automatically for pushes to `desktop/windows-installer`. Download the `COC-Ikeja-Windows-Installer` artifact from the successful run. Artifact retention is 14 days. This workflow does not deploy or modify the hosted database.

For local development on macOS, prepare matching local resources with `npm --prefix desktop run prepare:resources`, then run `npm --prefix desktop start`. This is not a Windows executable.

## Verification

- `npm --prefix desktop test`: independent installation credentials, persistence, corrupted settings, and redacted logs.
- `npm --prefix frontend test` and `npm --prefix frontend run typecheck`: app behavior and public runtime configuration.
- `node --import ./backend/node_modules/tsx/dist/loader.mjs desktop/scripts/smoke-local.cjs`: real disposable Docker-stack setup, migrations, first admin, password sign-in, dashboard rendering, saved attendance, duplicate protection, backups, and restart persistence. Run after preparing desktop resources. It creates its own test installation and removes only that test project's containers and volumes.
- The Windows installer must additionally be exercised on a Windows machine: install, missing-Docker handling, first setup, offline relaunch, update, and uninstall/data preservation.

The separate deferred production dashboard issue remains tracked in [KNOWN_ISSUES.md](KNOWN_ISSUES.md).

## GitHub Releases

Push a tag matching `desktop-v` plus `desktop/package.json`'s version after the Windows installer workflow succeeds. **Publish desktop release** finds a successful installer build with identical application/migration/packaging files, verifies the version, and publishes that tested executable as a preview release. It also uploads checksums and the Supabase setup files. Source code remains in Git; the installer is downloaded from the release's **Assets** section.

Desktop 0.3 adds per-zone member list numbering, combined zone/status/attendance filters, and first-name/surname A–Z or Z–A sorting. These are list controls; permanent member identifiers and saved records are unchanged.
