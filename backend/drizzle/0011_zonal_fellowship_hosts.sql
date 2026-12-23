ALTER TABLE "events" DROP CONSTRAINT "unique_recurring_service_date";--> statement-breakpoint
DROP INDEX "unique_event_name_date";--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "host_zone_id" uuid;--> statement-breakpoint
ALTER TABLE "attendance" ADD COLUMN "home_zone_id" uuid;--> statement-breakpoint
ALTER TABLE "recurring_services" ADD COLUMN "per_zone" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_host_zone_id_zones_id_fk" FOREIGN KEY ("host_zone_id") REFERENCES "public"."zones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_home_zone_id_zones_id_fk" FOREIGN KEY ("home_zone_id") REFERENCES "public"."zones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "unique_recurring_service_date" ON "events" USING btree ("recurring_service_id","date",coalesce("host_zone_id", '00000000-0000-0000-0000-000000000000'::uuid));--> statement-breakpoint
CREATE UNIQUE INDEX "unique_event_name_date" ON "events" USING btree ("name","date",coalesce("host_zone_id", '00000000-0000-0000-0000-000000000000'::uuid));
--> statement-breakpoint
-- Preserve the previous recording zone as a member's home-zone snapshot.
UPDATE public.attendance SET home_zone_id = zone_id WHERE user_id IS NOT NULL;
--> statement-breakpoint
-- Upgrade the standard fellowship schedule without guessing historical event hosts.
UPDATE public.recurring_services SET per_zone = true WHERE lower(trim(name)) = 'zonal fellowship';
