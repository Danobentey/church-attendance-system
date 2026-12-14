CREATE TABLE "recurring_services" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(200) NOT NULL,
	"category" "event_category" DEFAULT 'church_service' NOT NULL,
	"weekdays" integer[] NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "recurring_service_valid_days" CHECK (cardinality("recurring_services"."weekdays") > 0 AND "recurring_services"."weekdays" <@ ARRAY[0,1,2,3,4,5,6] AND array_position("recurring_services"."weekdays", NULL) IS NULL)
);
--> statement-breakpoint
ALTER TABLE "attendance" DROP CONSTRAINT "user_or_guest_required";--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "recurring_service_id" uuid;--> statement-breakpoint
ALTER TABLE "church_config" ADD COLUMN "default_service_id" uuid;--> statement-breakpoint
CREATE UNIQUE INDEX "recurring_service_name_unique" ON "recurring_services" USING btree (lower(trim("name")));--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_recurring_service_id_recurring_services_id_fk" FOREIGN KEY ("recurring_service_id") REFERENCES "public"."recurring_services"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "church_config" ADD CONSTRAINT "church_config_default_service_id_recurring_services_id_fk" FOREIGN KEY ("default_service_id") REFERENCES "public"."recurring_services"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "unique_recurring_service_date" UNIQUE("recurring_service_id","date");--> statement-breakpoint
ALTER TABLE "attendance" ADD CONSTRAINT "unique_event_guest" UNIQUE("event_id","guest_id");--> statement-breakpoint
ALTER TABLE "attendance" ADD CONSTRAINT "user_or_guest_required" CHECK ("attendance"."user_id" IS NOT NULL <> ("attendance"."guest_id" IS NOT NULL));