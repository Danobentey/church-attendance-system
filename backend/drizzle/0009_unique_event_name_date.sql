CREATE UNIQUE INDEX "unique_event_name_date" ON "events" USING btree ("name","date");
