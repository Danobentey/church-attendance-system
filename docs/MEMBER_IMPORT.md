# Member CSV import

From **Import & export**, choose a UTF-8 CSV and select **Review file**. The review shows valid rows, missing contacts, new zones, and row errors before anything is saved. Select **Import valid rows** to save the accepted records.

The template and member export use these columns:

| CSV column | Storage | Rules |
| --- | --- | --- |
| `first_name` | `users.first_name` | Required unless `full_name` is supplied. |
| `last_name` | `users.last_name` | Optional; blank is stored as `NULL`. |
| `full_name` | `users.full_name` | Original supplied name; derived from separated names when omitted. |
| `phone_number` | `users.phone_number` | Optional text; leading zeros and international prefixes are retained. |
| `email` | `users.email` | Optional; validated and stored lowercase. |
| `zone_name` | `zones.name` through `users.zone_id` | Required; matches case and cosmetic whitespace differences. |

The previous five-column template still works. A file with `full_name` and `zone_name` also works: the final word becomes the last name, with earlier words kept together as first names. A one-word name has no invented last name. Phones and emails stay missing when not supplied. Existing records receive a derived full name when migration `0010_member_csv_support` runs. Staff account creation still requires a last name and phone.

Admins may create missing zones during import. The review lists those zones and an explicit checkbox controls creation. Abbreviations and member IDs are assigned uniquely. Secretariat can import into existing zones, but cannot create zones through the importer. Zonal leaders cannot import members. Similar-looking zone names are not guessed or merged. `Ikeja Central` is the real zone; the seeded `Ikeja` zone and its members are test data. Do not rename or merge those test members into `Ikeja Central`. Normal seeding does not create demo data unless `SEED_DEMO_DATA=true` is explicitly set.

Existing members with the same normalized full name and zone are skipped. Different contact details, multiple existing matches, and emails already used by another person are reported for review. Existing records are never overwritten. Shared phone numbers do not identify or merge people. If two people genuinely share a name and zone, add the second person manually after verifying their identity.

All writes for one import run in a transaction, including zones and audit records. Invalid rows are listed separately and do not prevent later valid rows from importing. An unexpected database error rolls back that import's entire transaction. Concurrent imports are serialized to avoid duplicate member IDs. The CSV parser handles a UTF-8 BOM, quoted commas, doubled quotes, quoted multiline fields, CRLF, and malformed records. The limit is 500 KB.

## Database and validation

Run `npm run db:migrate` in `backend/` before using the updated app. The new migration preserves existing rows, adds `full_name`, and makes missing member phone/last-name values nullable. Keep the backend and frontend schema copies aligned.

From `frontend/`, run `npm test`, `npm run test:integration`, `npm run typecheck`, `npm run lint -- app tests`, and `npm run build`. Integration tests create and remove temporary local databases. To additionally verify a supplied file locally, set `MEMBERS_IMPORT_TEST_CSV` to its absolute path when running integration tests. The file is read only into the disposable test database and is not committed as a test fixture.

## Removing the confirmed Ikeja demo records

`backend/scripts/cleanup-demo-ikeja.sql` removes only the exact `Ikeja` test zone and its member records, linked member attendance, and hosted test services. It never merges them into `Ikeja Central`. Verify the target database and take a full backup first. This script requires migration 0011.

The transaction stops if the test zone has staff, login accounts, attendance belonging to other people, or conflicting archive snapshots. It archives exact originals in the private `service_history_archive` table with reason `approved_test_ikeja_cleanup`, then checks that the real `Ikeja Central` zone and all its user records are unchanged. Repeating the script after removal makes no changes. Archived records and the backup provide recovery paths; a database administrator should restore dependencies in order when restoring them.

Local cleanup removed one zone, one member, one attendance record, and one hosted test service, preserving all 24 Ikeja Central members. Hosted data must be inspected independently before applying any cleanup; do not assume the datasets match.
