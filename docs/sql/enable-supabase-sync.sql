-- Direct Supabase sync: additive migrations 0012 and 0013. Run as project database admin.
-- Review and back up production first. The whole installation is one transaction.
BEGIN;
DO $$
BEGIN
 IF to_regclass('drizzle.__drizzle_migrations') IS NULL THEN RAISE EXCEPTION 'Existing Drizzle migration history is required. Use the migration runner after reconciling the hosted schema.'; END IF;
 IF NOT EXISTS(SELECT 1 FROM drizzle.__drizzle_migrations WHERE created_at=1797541207162) THEN RAISE EXCEPTION 'Apply and verify migration 0011 before enabling sync.'; END IF;
 IF to_regclass('public.sync_devices') IS NOT NULL THEN RAISE EXCEPTION 'Sync tables already exist. Check the ledger and apply only missing migrations with the migration runner.'; END IF;
END $$;

CREATE TABLE "sync_attendance_feed" (
	"sequence" bigserial PRIMARY KEY NOT NULL,
	"attendance_id" uuid NOT NULL,
	CONSTRAINT "sync_attendance_feed_attendance_id_unique" UNIQUE("attendance_id")
);
--> statement-breakpoint
ALTER TABLE "sync_attendance_feed" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "sync_change_receipts" (
	"device_id" uuid NOT NULL,
	"source_id" uuid NOT NULL,
	"payload_hash" text NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sync_change_receipts_device_id_source_id_pk" PRIMARY KEY("device_id","source_id")
);
--> statement-breakpoint
ALTER TABLE "sync_change_receipts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "sync_changes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sequence" bigserial NOT NULL,
	"kind" text NOT NULL,
	"row_id" uuid NOT NULL,
	"operation" text NOT NULL,
	"base" jsonb,
	"base_remote" boolean DEFAULT false NOT NULL,
	"payload" jsonb,
	"status" text DEFAULT 'pending' NOT NULL,
	"last_error" text,
	"conflict_remote" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sync_changes_sequence_unique" UNIQUE("sequence"),
	CONSTRAINT "sync_change_operation_check" CHECK ("sync_changes"."operation" in ('save','delete')),
	CONSTRAINT "sync_change_status_check" CHECK ("sync_changes"."status" in ('pending','uploaded','conflict','discarded'))
);
--> statement-breakpoint
ALTER TABLE "sync_changes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "sync_devices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"token_hash" text NOT NULL,
	"owner_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "sync_devices_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
ALTER TABLE "sync_devices" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "sync_links" (
	"kind" text NOT NULL,
	"local_id" uuid NOT NULL,
	"remote_id" uuid NOT NULL,
	"baseline" jsonb,
	CONSTRAINT "sync_links_kind_local_id_pk" PRIMARY KEY("kind","local_id"),
	CONSTRAINT "sync_links_remote_unique" UNIQUE("kind","remote_id")
);
--> statement-breakpoint
ALTER TABLE "sync_links" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "sync_local_state" (
	"id" boolean PRIMARY KEY DEFAULT true NOT NULL,
	"production_url" text,
	"device_token" text,
	"device_id" uuid,
	"local_admin_id" uuid,
	"last_success" timestamp with time zone,
	"last_error" text,
	"attendance_cursor" text DEFAULT '0' NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	CONSTRAINT "sync_local_state_singleton" CHECK ("sync_local_state"."id")
);
--> statement-breakpoint
ALTER TABLE "sync_local_state" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "sync_outbox" (
	"attendance_id" uuid PRIMARY KEY NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"last_error" text,
	"remote_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sync_outbox_status_check" CHECK ("sync_outbox"."status" in ('pending','uploaded','conflict'))
);
--> statement-breakpoint
ALTER TABLE "sync_outbox" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "sync_receipts" (
	"device_id" uuid NOT NULL,
	"source_id" uuid NOT NULL,
	"attendance_id" uuid NOT NULL,
	"payload_hash" text NOT NULL,
	"captured_at" timestamp with time zone NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sync_receipts_device_id_source_id_pk" PRIMARY KEY("device_id","source_id")
);
--> statement-breakpoint
ALTER TABLE "sync_receipts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "sync_attendance_feed" ADD CONSTRAINT "sync_attendance_feed_attendance_id_attendance_id_fk" FOREIGN KEY ("attendance_id") REFERENCES "public"."attendance"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sync_change_receipts" ADD CONSTRAINT "sync_change_receipts_device_id_sync_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."sync_devices"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sync_devices" ADD CONSTRAINT "sync_devices_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sync_local_state" ADD CONSTRAINT "sync_local_state_local_admin_id_users_id_fk" FOREIGN KEY ("local_admin_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sync_outbox" ADD CONSTRAINT "sync_outbox_attendance_id_attendance_id_fk" FOREIGN KEY ("attendance_id") REFERENCES "public"."attendance"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sync_receipts" ADD CONSTRAINT "sync_receipts_device_id_sync_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."sync_devices"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sync_receipts" ADD CONSTRAINT "sync_receipts_attendance_id_attendance_id_fk" FOREIGN KEY ("attendance_id") REFERENCES "public"."attendance"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
CREATE FUNCTION public.queue_desktop_attendance() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM sync_local_state WHERE id) AND current_setting('church.sync_import',true) IS DISTINCT FROM '1' THEN
  INSERT INTO sync_outbox(attendance_id) VALUES(NEW.id) ON CONFLICT DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER queue_desktop_attendance AFTER INSERT ON public.attendance FOR EACH ROW EXECUTE FUNCTION public.queue_desktop_attendance();


CREATE FUNCTION public.queue_desktop_change() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
DECLARE row_value jsonb; old_value jsonb; initial_base jsonb; is_remote boolean := false; row_uuid uuid;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM sync_local_state WHERE id) OR current_setting('church.sync_import',true)='1' THEN
  IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
 END IF;
 IF TG_OP='DELETE' THEN row_value := to_jsonb(OLD); ELSE row_value := to_jsonb(NEW); END IF;
 IF TG_TABLE_NAME='users' AND row_value->>'role' <> 'member' THEN
  IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
 END IF;
 row_uuid := (row_value->>'id')::uuid;
 IF TG_OP <> 'INSERT' THEN
  old_value := to_jsonb(OLD);
  IF NOT EXISTS(SELECT 1 FROM sync_changes WHERE kind=TG_TABLE_NAME AND row_id=row_uuid AND status IN ('pending','conflict')) THEN
   SELECT baseline INTO initial_base FROM sync_links WHERE kind=TG_TABLE_NAME AND local_id=row_uuid;
   is_remote := initial_base IS NOT NULL;
  END IF;
  IF NOT is_remote THEN initial_base := old_value; END IF;
 END IF;
 INSERT INTO sync_changes(kind,row_id,operation,base,base_remote,payload)
 VALUES(TG_TABLE_NAME,row_uuid,CASE WHEN TG_OP='DELETE' THEN 'delete' ELSE 'save' END,initial_base,is_remote,
 CASE WHEN TG_OP='DELETE' THEN NULL ELSE row_value END);
 IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END $$;
CREATE TRIGGER queue_sync_zones AFTER INSERT OR UPDATE OR DELETE ON public.zones FOR EACH ROW EXECUTE FUNCTION public.queue_desktop_change();
CREATE TRIGGER queue_sync_users AFTER INSERT OR UPDATE OR DELETE ON public.users FOR EACH ROW EXECUTE FUNCTION public.queue_desktop_change();
CREATE TRIGGER queue_sync_guests AFTER INSERT OR UPDATE OR DELETE ON public.guests FOR EACH ROW EXECUTE FUNCTION public.queue_desktop_change();
CREATE TRIGGER queue_sync_recurring_services AFTER INSERT OR UPDATE OR DELETE ON public.recurring_services FOR EACH ROW EXECUTE FUNCTION public.queue_desktop_change();
CREATE TRIGGER queue_sync_events AFTER INSERT OR UPDATE OR DELETE ON public.events FOR EACH ROW EXECUTE FUNCTION public.queue_desktop_change();
CREATE TRIGGER queue_sync_church_config AFTER INSERT OR UPDATE OR DELETE ON public.church_config FOR EACH ROW EXECUTE FUNCTION public.queue_desktop_change();

CREATE FUNCTION public.publish_sync_attendance() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM sync_local_state WHERE id) THEN
  -- Allocate feed sequence numbers under a transaction lock so commit order cannot skip records.
  PERFORM pg_advisory_xact_lock(hashtext('sync-attendance-feed'));
  INSERT INTO sync_attendance_feed(attendance_id) VALUES(NEW.id) ON CONFLICT DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER publish_sync_attendance AFTER INSERT ON public.attendance FOR EACH ROW EXECUTE FUNCTION public.publish_sync_attendance();
INSERT INTO public.sync_attendance_feed(attendance_id) SELECT id FROM public.attendance ON CONFLICT DO NOTHING;

INSERT INTO drizzle.__drizzle_migrations(hash,created_at) VALUES('c9cf2fad14832bb92189be763d570ad88bf9abd4cc064725327a06d2f0aecd77',1798404683751);

ALTER TABLE public.sync_local_state ADD COLUMN public_anon_key text;
-- Public RPC entry points authenticate either a Supabase admin session or a scoped device token.
-- Helpers are private, tables remain behind RLS, and no production DB credential reaches a desktop.
CREATE FUNCTION public.desktop_sync_columns(kind text) RETURNS text[] LANGUAGE sql IMMUTABLE SET search_path=public AS $$
 SELECT CASE kind
 WHEN 'zones' THEN ARRAY['id','name','abbreviation','congregation','email','address']
 WHEN 'users' THEN ARRAY['id','email','phone_number','first_name','last_name','full_name','address','date_of_birth','next_of_kin','role','zone_id','zone_identifier','status']
 WHEN 'guests' THEN ARRAY['id','first_name','last_name','email','phone_number','congregation','address']
 WHEN 'recurring_services' THEN ARRAY['id','name','category','weekdays','per_zone','active']
 WHEN 'events' THEN ARRAY['id','recurring_service_id','host_zone_id','name','category','weekday','date','congregation']
 WHEN 'church_config' THEN ARRAY['id','church_name','address','contact_info','logo_url','services_initialized','default_service_id','default_service_name','recurring_service_names']
 ELSE NULL END;
$$;
CREATE FUNCTION public.desktop_sync_project(kind text, value jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path=public AS $$
 SELECT CASE WHEN value IS NULL OR value='null'::jsonb THEN NULL ELSE
 (SELECT jsonb_object_agg(key,coalesce(value->key,'null'::jsonb)) FROM unnest(public.desktop_sync_columns(kind)) key) END;
$$;
CREATE FUNCTION public.desktop_sync_pair(device_name text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE owner uuid; token text; device uuid;
BEGIN
 SELECT id INTO owner FROM public.users WHERE id=auth.uid() AND role='admin' AND status='active';
 IF owner IS NULL THEN RAISE EXCEPTION 'An active production administrator is required.' USING ERRCODE='42501'; END IF;
 IF length(trim(device_name)) NOT BETWEEN 1 AND 80 THEN RAISE EXCEPTION 'Enter a computer name.'; END IF;
 token := encode(sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text,'UTF8')),'hex');
 INSERT INTO public.sync_devices(name,token_hash,owner_id) VALUES(trim(device_name),encode(sha256(convert_to(token,'UTF8')),'hex'),owner) RETURNING id INTO device;
 RETURN jsonb_build_object('protocol',1,'id',device,'token',token);
END $$;
CREATE FUNCTION public.desktop_sync_devices() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE owner uuid; result jsonb;
BEGIN
 SELECT id INTO owner FROM public.users WHERE id=auth.uid() AND role='admin' AND status='active';
 IF owner IS NULL THEN RAISE EXCEPTION 'Administrator required.' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(d)),'[]') INTO result FROM (SELECT id,name,created_at,revoked_at FROM public.sync_devices WHERE owner_id=owner ORDER BY created_at DESC) d;
 RETURN result;
END $$;
CREATE FUNCTION public.desktop_sync_revoke(device_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.users WHERE id=auth.uid() AND role='admin' AND status='active') THEN RAISE EXCEPTION 'Administrator required.' USING ERRCODE='42501'; END IF;
 UPDATE public.sync_devices SET revoked_at=now() WHERE id=device_id AND owner_id=auth.uid();
END $$;
CREATE FUNCTION public.desktop_sync_apply_change(device uuid,item jsonb) RETURNS jsonb LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE kind text := item->>'kind'; source uuid := (item->>'id')::uuid; row_uuid uuid := (item->>'rowId')::uuid;
 current_row jsonb; desired jsonb; base_row jsonb; fields text[]; field_list text; select_list text; updates text;
 digest text := encode(sha256(convert_to(item::text,'UTF8')),'hex'); previous text;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtext('cloud-sync-writes'));
 fields := public.desktop_sync_columns(kind);
 IF fields IS NULL OR item->>'operation' NOT IN ('save','delete') THEN RAISE EXCEPTION 'Invalid record operation.'; END IF;
 SELECT payload_hash INTO previous FROM public.sync_change_receipts WHERE device_id=device AND source_id=source;
 IF previous IS NOT NULL THEN
  IF previous<>digest THEN RAISE EXCEPTION 'Operation ID reused.'; END IF;
  RETURN jsonb_build_object('id',source,'ok',true);
 END IF;
 EXECUTE format('SELECT to_jsonb(t) FROM public.%I t WHERE id=$1 FOR UPDATE',kind) INTO current_row USING row_uuid;
 IF kind='users' AND (coalesce(current_row->>'role','member')<>'member' OR coalesce(item->'payload'->>'role','member')<>'member') THEN RAISE EXCEPTION 'Staff identities are not synchronized.'; END IF;
 current_row := public.desktop_sync_project(kind,current_row);
 desired := public.desktop_sync_project(kind,item->'payload');
 base_row := public.desktop_sync_project(kind,item->'base');
 IF desired IS NOT NULL AND (desired->>'id')::uuid IS DISTINCT FROM row_uuid THEN RAISE EXCEPTION 'Record ID mismatch.'; END IF;
 IF current_row IS DISTINCT FROM desired AND current_row IS DISTINCT FROM base_row THEN
  RETURN jsonb_build_object('id',source,'ok',false,'error','This record changed on another computer. Review both versions.','remote',current_row);
 END IF;
 IF item->>'operation'='save' AND desired IS NOT NULL THEN
  SELECT string_agg(quote_ident(f),','),string_agg('r.'||quote_ident(f),','),string_agg(format('%I=excluded.%I',f,f),',') FILTER(WHERE f<>'id') INTO field_list,select_list,updates FROM unnest(fields) f;
  IF kind IN ('zones','users','events','church_config') THEN updates:=updates||',updated_at=now()'; END IF;
  EXECUTE format('INSERT INTO public.%I (%s) SELECT %s FROM jsonb_populate_record(NULL::public.%I,$1) r ON CONFLICT(id) DO UPDATE SET %s',kind,field_list,select_list,kind,updates) USING desired;
 ELSIF item->>'operation'='delete' AND desired IS NULL THEN
  EXECUTE format('DELETE FROM public.%I WHERE id=$1',kind) USING row_uuid;
 ELSE RAISE EXCEPTION 'Invalid operation payload.';
 END IF;
 INSERT INTO public.sync_change_receipts(device_id,source_id,payload_hash) VALUES(device,source,digest);
 RETURN jsonb_build_object('id',source,'ok',true);
EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('id',source,'ok',false,'error','The change violates production data rules. Resolve it before retrying.','remote',current_row);
END $$;
CREATE FUNCTION public.desktop_sync_accept_attendance(device uuid,owner uuid,item jsonb) RETURNS jsonb LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE source uuid:=(item->>'id')::uuid; member uuid:=(item->>'userId')::uuid; guest uuid:=(item->>'guestId')::uuid;
 zone uuid:=(item->>'zoneId')::uuid; home uuid:=(item->>'homeZoneId')::uuid; captured timestamptz:=(item->>'timestamp')::timestamptz;
 day date:=(item->'event'->>'date')::date; host uuid:=(item->'event'->>'hostZoneId')::uuid; schedule_id uuid:=(item->'event'->>'recurringServiceId')::uuid;
 event_row public.events%ROWTYPE; schedule public.recurring_services%ROWTYPE; record_id uuid; previous public.sync_receipts%ROWTYPE;
 capture_day date:=(captured AT TIME ZONE 'Africa/Lagos')::date; digest text:=encode(sha256(convert_to(item::text,'UTF8')),'hex');
BEGIN
 PERFORM pg_advisory_xact_lock(hashtext('cloud-sync-writes'));
 SELECT * INTO previous FROM public.sync_receipts WHERE device_id=device AND source_id=source;
 IF FOUND THEN
  IF previous.payload_hash<>digest THEN RAISE EXCEPTION 'Operation ID reused.'; END IF;
  RETURN jsonb_build_object('id',source,'ok',true,'remoteId',previous.attendance_id);
 END IF;
 IF (member IS NULL)=(guest IS NULL) OR captured>now()+interval '5 minutes' OR day>capture_day OR day<capture_day-extract(dow FROM capture_day)::int THEN RAISE EXCEPTION 'Attendance capture is outside its eligible church week.'; END IF;
 SELECT * INTO event_row FROM public.events WHERE id=(item->'event'->>'id')::uuid;
 IF event_row.id IS NULL AND schedule_id IS NOT NULL THEN
  SELECT * INTO schedule FROM public.recurring_services WHERE id=schedule_id;
  IF schedule.id IS NULL OR NOT schedule.active OR NOT extract(dow FROM day)::int=ANY(schedule.weekdays) OR schedule.per_zone<>(host IS NOT NULL) THEN RAISE EXCEPTION 'Production schedule changed.'; END IF;
  INSERT INTO public.events(recurring_service_id,host_zone_id,name,category,date,weekday) VALUES(schedule_id,host,schedule.name,schedule.category,day,extract(dow FROM day)::int) ON CONFLICT DO NOTHING;
  SELECT * INTO event_row FROM public.events WHERE recurring_service_id=schedule_id AND date=day AND host_zone_id IS NOT DISTINCT FROM host;
 END IF;
 IF event_row.id IS NULL OR event_row.date<>day OR event_row.host_zone_id IS DISTINCT FROM host OR (host IS NOT NULL AND host<>zone) THEN RAISE EXCEPTION 'Production service changed.'; END IF;
 IF member IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.users WHERE id=member AND role='member' AND status='active') THEN RAISE EXCEPTION 'Active member not found.'; END IF;
 IF guest IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.guests WHERE id=guest) THEN RAISE EXCEPTION 'Guest not found.'; END IF;
 INSERT INTO public.attendance(event_id,user_id,guest_id,zone_id,home_zone_id,attendance_type,timestamp,recorded_by)
 VALUES(event_row.id,member,guest,zone,home,(item->>'attendanceType')::public.attendance_type,captured,owner) ON CONFLICT DO NOTHING;
 SELECT id INTO record_id FROM public.attendance WHERE event_id=event_row.id AND (user_id=member OR guest_id=guest);
 IF record_id IS NULL THEN RAISE EXCEPTION 'Attendance could not be saved.'; END IF;
 INSERT INTO public.sync_receipts(device_id,source_id,attendance_id,payload_hash,captured_at) VALUES(device,source,record_id,digest,captured);
 RETURN jsonb_build_object('id',source,'ok',true,'remoteId',record_id);
EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('id',source,'ok',false,'error','Person, zone, or service no longer match production. Review this attendance.');
END $$;
CREATE FUNCTION public.desktop_sync_exchange(device_token text,request jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE device public.sync_devices%ROWTYPE; action text:=request->>'action'; result jsonb:='{}'; rows_json jsonb:='{}'; kind text; fields text; items jsonb; item jsonb; changes jsonb:='[]'; attendance_json jsonb:='[]'; cursor_value bigint;
BEGIN
 IF device_token !~ '^[a-f0-9]{64}$' OR octet_length(request::text)>512000 THEN RAISE EXCEPTION 'Invalid sync request.' USING ERRCODE='42501'; END IF;
 SELECT d.* INTO device FROM public.sync_devices d JOIN public.users u ON u.id=d.owner_id WHERE d.token_hash=encode(sha256(convert_to(device_token,'UTF8')),'hex') AND d.revoked_at IS NULL AND u.role='admin' AND u.status='active';
 IF device.id IS NULL THEN RAISE EXCEPTION 'Device access was revoked. Pair again.' USING ERRCODE='42501'; END IF;
 IF action='snapshot' THEN
  FOREACH kind IN ARRAY ARRAY['zones','users','guests','recurring_services','events','church_config'] LOOP
   SELECT string_agg(quote_ident(f),',') INTO fields FROM unnest(public.desktop_sync_columns(kind)) f;
   EXECUTE format('SELECT coalesce(jsonb_agg(to_jsonb(t)),''[]'') FROM (SELECT %s FROM public.%I %s ORDER BY id LIMIT 10001)t',fields,kind,CASE WHEN kind='users' THEN 'WHERE role=''member''' ELSE '' END) INTO items;
   IF jsonb_array_length(items)>10000 THEN RAISE EXCEPTION 'Reference snapshot exceeds 10000 records per table.'; END IF;
   rows_json:=rows_json||jsonb_build_object(kind,items);
  END LOOP;
  RETURN jsonb_build_object('protocol',1,'rows',rows_json,'attendance','[]'::jsonb);
 ELSIF action='attendance' THEN
  IF coalesce(request->>'after','0') !~ '^\d{1,18}$' THEN RAISE EXCEPTION 'Invalid cursor.'; END IF;
  cursor_value:=coalesce(request->>'after','0')::bigint;
  SELECT coalesce(jsonb_agg(to_jsonb(t)),'[]') INTO items FROM (
   SELECT f.sequence::text AS sequence,a.id,a.event_id,a.user_id,a.guest_id,a.zone_id,a.home_zone_id,a.attendance_type,a.timestamp
   FROM public.sync_attendance_feed f JOIN public.attendance a ON a.id=f.attendance_id WHERE f.sequence>cursor_value ORDER BY f.sequence LIMIT 500
  ) t;
  RETURN jsonb_build_object('protocol',1,'attendance',items,'cursor',coalesce(items->-1->>'sequence',cursor_value::text),'more',jsonb_array_length(items)=500);
 ELSIF action='push' THEN
  IF request->>'protocol'<>'1' OR jsonb_typeof(request->'changes')<>'array' OR jsonb_typeof(request->'attendance')<>'array' OR jsonb_array_length(request->'changes')>50 OR jsonb_array_length(request->'attendance')>50 THEN RAISE EXCEPTION 'Invalid sync batch.'; END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(request->'changes') LOOP changes:=changes||jsonb_build_array(public.desktop_sync_apply_change(device.id,item)); END LOOP;
  FOR item IN SELECT value FROM jsonb_array_elements(request->'attendance') LOOP attendance_json:=attendance_json||jsonb_build_array(public.desktop_sync_accept_attendance(device.id,device.owner_id,item)); END LOOP;
  RETURN jsonb_build_object('protocol',1,'changes',changes,'attendance',attendance_json);
 END IF;
 RAISE EXCEPTION 'Unsupported sync action.';
END $$;
REVOKE ALL ON FUNCTION public.desktop_sync_columns(text),public.desktop_sync_project(text,jsonb),public.desktop_sync_apply_change(uuid,jsonb),public.desktop_sync_accept_attendance(uuid,uuid,jsonb) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.desktop_sync_pair(text),public.desktop_sync_devices(),public.desktop_sync_revoke(uuid),public.desktop_sync_exchange(text,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.desktop_sync_pair(text),public.desktop_sync_devices(),public.desktop_sync_revoke(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.desktop_sync_exchange(text,jsonb) TO anon,authenticated;
NOTIFY pgrst,'reload schema';

INSERT INTO drizzle.__drizzle_migrations(hash,created_at) VALUES('8a4da4920c51761df22865020cc5ad6bc1bc4642bdf63ee218c6a161b14f2077',1798406000000);
COMMIT;
