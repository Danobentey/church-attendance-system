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
