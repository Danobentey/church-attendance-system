CREATE UNIQUE INDEX "unique_event_guest" ON "attendance" USING btree ("event_id","guest_id") WHERE "attendance"."guest_id" IS NOT NULL;
