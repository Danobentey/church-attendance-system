-- Approved cleanup: exact test zone "Ikeja" only. Never rename/merge into "Ikeja Central".
-- Requires migration 0011. Take a full database backup before executing.
-- Original deleted rows remain in the private service_history_archive table.
BEGIN;
SET LOCAL lock_timeout = '5s';
LOCK TABLE public.zones, public.users, public.events, public.attendance, public.audit_log
  IN SHARE ROW EXCLUSIVE MODE;

DO $$
DECLARE
  test_zone uuid;
  central_zone uuid;
  before_central jsonb;
  after_central jsonb;
  source_name text;
  predicate text;
  mismatches bigint;
BEGIN
  SELECT id INTO test_zone FROM public.zones WHERE name = 'Ikeja';
  IF test_zone IS NULL THEN
    RAISE NOTICE 'No exact Ikeja test zone exists; nothing changed.';
    RETURN;
  END IF;
  SELECT id INTO central_zone FROM public.zones WHERE name = 'Ikeja Central';
  IF central_zone IS NULL THEN
    RAISE EXCEPTION 'Ikeja Central must be verified before cleanup.';
  END IF;
  SELECT jsonb_build_object(
    'zone', (SELECT to_jsonb(z) FROM public.zones z WHERE id = central_zone),
    'members', (SELECT coalesce(jsonb_agg(to_jsonb(u) ORDER BY id), '[]') FROM public.users u WHERE zone_id = central_zone)
  ) INTO before_central;

  IF EXISTS (SELECT 1 FROM public.users WHERE zone_id = test_zone AND role <> 'member') THEN
    RAISE EXCEPTION 'Staff assigned to test zone; cleanup stopped.';
  END IF;
  IF EXISTS (SELECT 1 FROM auth.users WHERE id IN (SELECT id FROM public.users WHERE zone_id = test_zone)) THEN
    RAISE EXCEPTION 'Test zone includes login accounts; cleanup stopped.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.attendance a
    WHERE (a.zone_id = test_zone OR a.home_zone_id = test_zone OR a.event_id IN
      (SELECT id FROM public.events WHERE host_zone_id = test_zone))
    AND (a.user_id IS NULL OR a.user_id NOT IN (SELECT id FROM public.users WHERE zone_id = test_zone AND role = 'member'))
  ) THEN
    RAISE EXCEPTION 'Other people have attendance linked to test zone; cleanup stopped.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.attendance WHERE recorded_by IN (SELECT id FROM public.users WHERE zone_id = test_zone)) THEN
    RAISE EXCEPTION 'Test members recorded attendance; cleanup stopped.';
  END IF;

  -- Keep exact recoverable originals, refusing to overwrite an older archive snapshot.
  FOR source_name, predicate IN
    SELECT * FROM (VALUES
      ('zones', format('id = %L::uuid', test_zone)),
      ('users', format('zone_id = %L::uuid AND role = ''member''', test_zone)),
      ('events', format('host_zone_id = %L::uuid', test_zone)),
      ('attendance', format('user_id IN (SELECT id FROM public.users WHERE zone_id = %L::uuid AND role = ''member'')', test_zone)),
      ('audit_log', format('user_id IN (SELECT id FROM public.users WHERE zone_id = %L::uuid AND role = ''member'')', test_zone))
    ) AS sources(table_name, condition)
  LOOP
    EXECUTE format(
      'INSERT INTO public.service_history_archive (source_table, source_id, row_data, reason)
       SELECT %L, id, to_jsonb(r), ''approved_test_ikeja_cleanup'' FROM public.%I r WHERE %s
       ON CONFLICT (source_table, source_id) DO NOTHING', source_name, source_name, predicate);
    EXECUTE format(
      'SELECT count(*) FROM public.%I r JOIN public.service_history_archive a
       ON a.source_table = %L AND a.source_id = r.id WHERE (%s) AND a.row_data IS DISTINCT FROM to_jsonb(r)',
      source_name, source_name, predicate) INTO mismatches;
    IF mismatches > 0 THEN
      RAISE EXCEPTION 'Existing archive differs for %; cleanup stopped.', source_name;
    END IF;
  END LOOP;

  DELETE FROM public.attendance WHERE user_id IN (SELECT id FROM public.users WHERE zone_id = test_zone AND role = 'member');
  DELETE FROM public.audit_log WHERE user_id IN (SELECT id FROM public.users WHERE zone_id = test_zone AND role = 'member');
  DELETE FROM public.events WHERE host_zone_id = test_zone;
  DELETE FROM public.users WHERE zone_id = test_zone AND role = 'member';
  DELETE FROM public.zones WHERE id = test_zone;

  SELECT jsonb_build_object(
    'zone', (SELECT to_jsonb(z) FROM public.zones z WHERE id = central_zone),
    'members', (SELECT coalesce(jsonb_agg(to_jsonb(u) ORDER BY id), '[]') FROM public.users u WHERE zone_id = central_zone)
  ) INTO after_central;
  IF before_central IS DISTINCT FROM after_central THEN
    RAISE EXCEPTION 'Ikeja Central changed; rolling back cleanup.';
  END IF;
END $$;
COMMIT;
