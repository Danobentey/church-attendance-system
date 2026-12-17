CREATE TABLE IF NOT EXISTS "service_history_archive" (
	"source_table" varchar(50) NOT NULL,
	"source_id" uuid NOT NULL,
	"row_data" jsonb NOT NULL,
	"reason" varchar(100) NOT NULL,
	"archived_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "service_history_archive_source_table_source_id_pk" PRIMARY KEY("source_table","source_id")
);
--> statement-breakpoint
ALTER TABLE "service_history_archive" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "church_config" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "audit_log" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
-- Lock writers until history consolidation and uniqueness are installed together.
LOCK TABLE "events", "attendance" IN SHARE ROW EXCLUSIVE MODE;
--> statement-breakpoint
-- Prefer a schedule-linked occurrence, then the earliest original event.
CREATE TEMP TABLE service_event_merge_map ON COMMIT DROP AS
SELECT id AS old_id, keep_id FROM (
  SELECT id, first_value(id) OVER (
    PARTITION BY name, date
    ORDER BY (recurring_service_id IS NOT NULL) DESC, created_at, id
  ) AS keep_id FROM public.events
) ranked WHERE id <> keep_id;
--> statement-breakpoint
INSERT INTO public.service_history_archive (source_table, source_id, row_data, reason)
SELECT 'events', e.id, to_jsonb(e), 'duplicate_event_name_date'
FROM public.events e JOIN service_event_merge_map m ON e.id = m.old_id
ON CONFLICT DO NOTHING;
--> statement-breakpoint
-- Rank check-ins by their destination event before changing any foreign keys.
CREATE TEMP TABLE service_attendance_merge_map ON COMMIT DROP AS
SELECT a.id, coalesce(m.keep_id, a.event_id) AS event_id,
  m.old_id IS NOT NULL AS moved,
  row_number() OVER (
    PARTITION BY coalesce(m.keep_id, a.event_id), a.user_id, a.guest_id
    ORDER BY a.timestamp, a.id
  ) AS position
FROM public.attendance a LEFT JOIN service_event_merge_map m ON a.event_id = m.old_id;
--> statement-breakpoint
INSERT INTO public.service_history_archive (source_table, source_id, row_data, reason)
SELECT 'attendance', a.id, to_jsonb(a),
  CASE WHEN m.position > 1 THEN 'duplicate_checkin_after_event_merge' ELSE 'event_relinked' END
FROM public.attendance a JOIN service_attendance_merge_map m ON a.id = m.id
WHERE m.moved OR m.position > 1
ON CONFLICT DO NOTHING;
--> statement-breakpoint
-- Remove duplicate check-ins first so existing member/guest constraints stay valid.
DELETE FROM public.attendance a USING service_attendance_merge_map m
WHERE a.id = m.id AND m.position > 1;
--> statement-breakpoint
UPDATE public.attendance a SET event_id = m.event_id
FROM service_attendance_merge_map m WHERE a.id = m.id AND m.moved;
--> statement-breakpoint
DELETE FROM public.events e USING service_event_merge_map m WHERE e.id = m.old_id;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "unique_event_name_date" ON "events" USING btree ("name","date");
