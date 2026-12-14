# Services and attendance

Administrators configure recurring services under **Settings → Services Setup**. Each schedule has a stable ID, name, category, one or more weekdays, and an active/paused state. **Set default** selects the preferred schedule when it has an occurrence today. Staff can select another service from the header or **Today's Services**. Administrators can also create a one-off service for a specific date on that page.

Dates use **Africa/Lagos**, independent of the server timezone. On authenticated app loads, each active schedule due today generates one missing occurrence. There is no background scheduler or automatic backfill for days when nobody opens the app. Existing one-off services do not prevent scheduled services from appearing. Concurrent requests cannot create multiple occurrences for the same schedule/date.

The `recurring_services` table holds schedules. `events.recurring_service_id` links an occurrence to its schedule; each occurrence retains its own name, category, date and ID. `attendance.event_id` links check-ins to that occurrence. Attendance references either a member (`user_id`) or a guest (`guest_id`), plus the recording zone and staff user. Database constraints prevent duplicate member and guest check-ins for the same event.

Editing or pausing a schedule does not rewrite or remove occurrences already created, including today's occurrence. Changes affect subsequent generation. Pausing also clears that schedule as the preferred default. Members use their current stored zone. Staff select a guest recording zone; zonal leaders can only use their assigned zone. Check-in accepts today's services only, verifies people and permissions on the server, and reloads saved check-ins after a refresh. Backups include schedules as well as occurrences and attendance.

## Database upgrade

Run `npm run db:migrate` from `backend/`. This applies Drizzle-generated migrations and runs the transactional, repeatable legacy configuration upgrade. Do not substitute `drizzle-kit migrate` directly: that does not run the data upgrade.

Existing name-only recurring settings retain their previous daily behavior until an administrator edits their weekdays. When no names were configured, the previous built-in weekday defaults become editable schedules. Existing matching occurrences are linked without changing their IDs or attendance. Historical duplicate occurrences are retained; only one per schedule/date is linked.

Existing duplicate guest check-ins or rows containing both/neither person IDs must be reviewed before the new constraints can be installed; migration fails rather than silently deleting attendance.

## Verification

Install dependencies in both folders. From `frontend/`:

- `npm test`: date boundaries, schedule validation, and service selection.
- `npm run test:integration`: creates a temporary **local-only** PostgreSQL database, applies all migrations, verifies the data upgrade, concurrency, schedules, attendance and permissions, and drops the temporary database afterward. Reads `DATABASE_URL` from `.env.local`; requires local database creation privileges.
- `npm run typecheck` and `npm run build`: TypeScript and production checks.

The tests reuse the backend's existing `tsx` dependency.
