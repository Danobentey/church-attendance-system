# Services and attendance

Administrators configure recurring services under **Settings → Services Setup**. Each schedule has a stable ID, name, category, one or more weekdays, and an active/paused state. **Set default** selects the preferred schedule when it has an occurrence today. Staff can select another service from the header or **Today's Services**. Administrators can also create a one-off service for a specific date on that page.

Dates use **Africa/Lagos**, independent of the server timezone. On authenticated app loads, each active schedule due today generates one missing occurrence. There is no background scheduler or automatic backfill for days when nobody opens the app. Existing one-off services do not prevent scheduled services from appearing. Concurrent requests cannot create multiple occurrences for the same schedule/date.

The `recurring_services` table holds schedules. `events.recurring_service_id` links an occurrence to its schedule; each occurrence retains its own name, category, date and ID. `attendance.event_id` links check-ins to that occurrence. Attendance references either a member (`user_id`) or a guest (`guest_id`), plus the recording zone and staff user. Database constraints prevent duplicate member and guest check-ins for the same event.

Editing or pausing a schedule does not rewrite or remove occurrences already created, including today's occurrence. Changes affect subsequent generation. Pausing also clears that schedule as the preferred default. Members use their current stored zone. Staff select a guest recording zone; zonal leaders can only use their assigned zone. Check-in accepts today's services only, verifies people and permissions on the server, and reloads saved check-ins after a refresh. Backups include schedules, occurrences, attendance, and the upgrade's original-row archive.

## Database upgrade

Run `npm run db:migrate` from `backend/`. This runs a transactional preflight, applies the migrations, and performs the repeatable legacy configuration upgrade. Do not substitute `drizzle-kit migrate` directly: that omits the preflight needed before immutable migration 0007 and the configuration upgrade.

Existing name-only recurring settings retain their previous daily behavior until an administrator edits their weekdays. When no names were configured, the previous built-in weekday defaults become editable schedules. Existing matching occurrences are linked without changing their IDs or attendance.

Migrations 0000–0008 and their snapshots stay unchanged. The newer `0009_reconcile_service_history` incorporates PR #1's event uniqueness and RLS changes after those migrations. The guest uniqueness constraint from local migration 0007 is reused. Its preflight also supports databases that trialled the original PR's older standalone guest index.

The preflight archives duplicate guest check-ins before installing migration 0007, keeping the earliest timestamp/ID. A temporary uniqueness guard prevents new duplicates between repair and migration. Rows containing both/neither person IDs stop the upgrade before changes, because choosing the correct person requires review.

Migration 0009 consolidates exact same-name/same-date occurrences under a writer lock. A schedule-linked occurrence is preferred, then the earliest created event/ID. It moves attendance to that occurrence and retains each person's earliest timestamp/ID when check-ins overlap. Every removed event/check-in and every relinked check-in is saved first in `service_history_archive` with its original ID and complete JSON row. No original history is discarded. Original event links are available in `row_data.event_id`; `source_table`, `source_id`, and `reason` identify each archived row. Admin JSON backups include this archive. RLS denies direct client access.

The upgrade is repeatable and supports fresh databases, legacy migration 0006, the already-applied local migration 0008, and the original PR's older migration history. Do not edit applied migrations to resolve numbering conflicts. After future schema changes, generate a new migration and retain its matching snapshot. An unchanged schema must make `npm run db:generate` report no changes.

## Verification

Install dependencies in both folders. From `frontend/`:

- `npm test`: date boundaries, schedule validation, service selection, CSV escaping, and staff-zone validation.
- `npm run test:integration`: creates temporary **local-only** PostgreSQL databases; tests fresh installs, all supported upgrade histories, duplicate cleanup, archive recovery, RLS, concurrency, schedules, attendance, and permissions; drops the databases afterward. Reads `DATABASE_URL` from `.env.local`; requires local database creation privileges and the Supabase `authenticated` role.
- `npm run typecheck` and `npm run build`: TypeScript and production checks.

The tests reuse the backend's existing `tsx` dependency.

## Attendance permissions

The highest role is `admin`; there is no separate `superadmin` role. Permissions are checked on the server, independently of the selected service in the browser.

| Role | Attendance recording |
| --- | --- |
| Admin | Today and earlier existing services in the current Sunday–Saturday week, Africa/Lagos |
| Secretariat | Today’s services, across zones |
| Zonal leader | Today’s services, within their assigned zone |
| Member | Cannot record attendance |

The selector includes dates and preserves today’s configured default. Admins can add missed check-ins to an earlier service; duplicate check-ins remain blocked. No services from previous weeks or future dates are writable. Historical services are not generated from current schedules. Backdated check-ins retain the actual recording timestamp and recorder, link to the selected service’s date, and include its event ID in the check-in audit metadata. This feature adds missed attendance; it does not delete existing records or move them to another service.

## Tablet member check-in

Admin and secretariat staff can choose **Tablet mode** on Check-in (`/tablet`). It is a separate, authenticated screen without the staff sidebar. A member taps their zone, then their name. Only active members with an assigned zone are listed, alphabetically; the browser receives names and IDs but no phone numbers, emails, addresses, or attendance history.

After the server saves the attendance, a native confirmation dialog says “You’re checked in” and “Please mark attendance only for yourself.” It closes after 2.5 seconds and returns to the zone list. “Next member” and standard dialog dismissal also return to zones. Failed writes and duplicate check-ins show an error rather than a success message. Repeated taps are blocked while saving and duplicate database constraints remain enforced.

Tablet mode always uses today's service in Africa/Lagos, including for admin operators. Staff select the service before members arrive. If the date changes, refresh the screen; the server rejects yesterday's service. **Exit tablet mode** returns to staff Check-in. This is a presentation mode within a staff session, not an isolated kiosk account or a PIN-locked device. The self-check-in reminder does not verify the identity of the person tapping a name. Staff should supervise the device.

## Zonal fellowship hosts and visiting members

Recurring schedules can enable **Separate meeting for each zone**. Each matching date then creates one occurrence per host zone, with a distinct event ID. The standard “Zonal Fellowship” schedule is enabled by migration 0011; custom fellowship schedules can enable it through Services Setup. New zones receive their own occurrence on the next generation for that day. Admins can also select a host zone when creating a one-off service.

Service selectors, tablet mode, attendance logs, and person history show the host zone in the service label. Zonal leaders automatically prefer their own host meeting and cannot record another zone's fellowship. At their own fellowship they can record visiting members from any home zone; church-wide check-in remains restricted to their own members. Visitor contact details are not exposed in their member picker.

`events.host_zone_id` identifies the meeting's host. For new member attendance, `attendance.home_zone_id` snapshots the member's home zone and `attendance.zone_id` identifies the host/recording zone. For church-wide services the recording zone remains the member's home zone. Membership in `users.zone_id` is never changed by a visit. Guest attendance uses the fellowship host automatically. Weekly reports and zone totals therefore count a visitor at the host meeting, while attendance CSVs include separate Host zone and Home zone columns.

Migration **0011_zonal_fellowship_hosts** preserves all event and attendance IDs, backfills home-zone snapshots from previous recording zones, and allows distinct host occurrences without weakening duplicate protection within a meeting. Older shared fellowship occurrences retain an unknown host; when linked to a per-zone schedule they remain readable in history but are excluded from check-in. The migration never splits or guesses hosts for that history. Run `npm run db:migrate` from `backend` against the intended database before deploying this code.
