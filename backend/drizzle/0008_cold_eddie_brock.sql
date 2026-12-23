ALTER TABLE "recurring_services" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "church_config" ADD COLUMN "services_initialized" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE POLICY "recurring_services_read" ON "recurring_services" AS PERMISSIVE FOR SELECT TO "authenticated" USING (public.get_my_role() IN ('admin', 'secretariat', 'zonal_leader'));--> statement-breakpoint
CREATE POLICY "recurring_services_admin" ON "recurring_services" AS PERMISSIVE FOR ALL TO "authenticated" USING (public.get_my_role() = 'admin') WITH CHECK (public.get_my_role() = 'admin');