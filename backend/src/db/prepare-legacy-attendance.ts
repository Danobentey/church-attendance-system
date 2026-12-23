import type postgres from "postgres";

/** Runs before immutable migration 0007 installs guest uniqueness on legacy databases. */
export async function prepareLegacyAttendance(client: postgres.Sql) {
  await client.begin(async (transaction) => {
    const tx = transaction as unknown as postgres.Sql;
    const [tables] = await tx`select to_regclass('public.attendance') as attendance`;
    if (!tables.attendance) return;
    await tx`lock table public.attendance in share row exclusive mode`;
    const [invalid] = await tx`select exists (select 1 from public.attendance
      where (user_id is null) = (guest_id is null)) as found`;
    if (invalid.found) throw new Error("Attendance rows with both/neither person IDs require review before migration. No history was changed.");
    const [duplicates] = await tx`select exists (
      select 1 from public.attendance where guest_id is not null
      group by event_id, guest_id having count(*) > 1
    ) as found`;
    if (duplicates.found) {
      await tx`create table if not exists public.service_history_archive (
        source_table varchar(50) not null, source_id uuid not null,
        row_data jsonb not null, reason varchar(100) not null,
        archived_at timestamptz not null default now(),
        constraint service_history_archive_source_table_source_id_pk primary key (source_table, source_id)
      )`;
      await tx`alter table public.service_history_archive enable row level security`;
      await tx`with ranked as (
        select id, row_number() over (partition by event_id, guest_id order by timestamp, id) as position
        from public.attendance where guest_id is not null
      ) insert into public.service_history_archive (source_table, source_id, row_data, reason)
        select 'attendance', a.id, to_jsonb(a), 'duplicate_guest_checkin'
        from public.attendance a join ranked r on r.id = a.id where r.position > 1
        on conflict do nothing`;
      await tx`with ranked as (
        select id, row_number() over (partition by event_id, guest_id order by timestamp, id) as position
        from public.attendance where guest_id is not null
      ) delete from public.attendance a using ranked r where a.id = r.id and r.position > 1`;
    }
    // A database that trialled the original PR has a standalone index with this name.
    // Migration 0007 will create the equivalent constraint/index; applied local constraints stay intact.
    const [legacyIndex] = await tx`select exists (
      select 1 from pg_indexes where schemaname = 'public' and indexname = 'unique_event_guest'
    ) and not exists (
      select 1 from pg_constraint where conrelid = 'public.attendance'::regclass and conname = 'unique_event_guest'
    ) and not exists (
      select 1 from information_schema.columns where table_schema = 'public'
        and table_name = 'events' and column_name = 'recurring_service_id'
    ) as replace_index`;
    const [constraint] = await tx`select exists (select 1 from pg_constraint
      where conrelid = 'public.attendance'::regclass and conname = 'unique_event_guest') as installed`;
    if (!constraint.installed) {
      // Prevent new duplicates between the repair transaction and immutable migration 0007.
      await tx`create unique index if not exists legacy_guest_uniqueness_guard
        on public.attendance (event_id, guest_id) where guest_id is not null`;
    }
    if (legacyIndex.replace_index) await tx`drop index public.unique_event_guest`;
  });
}
