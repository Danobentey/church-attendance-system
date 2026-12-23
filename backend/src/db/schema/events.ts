import {
  pgTable,
  uuid,
  varchar,
  integer,
  date,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { zones } from "./zones";
import { recurringServices } from "./recurring_services";
import { eventCategoryEnum } from "./enums";

export const events = pgTable("events", {
  id: uuid("id").defaultRandom().primaryKey(),
  recurringServiceId: uuid("recurring_service_id").references(() => recurringServices.id),
  hostZoneId: uuid("host_zone_id").references(() => zones.id),
  name: varchar("name", { length: 255 }).notNull(),
  category: eventCategoryEnum("category").notNull(),
  weekday: integer("weekday"),
  date: date("date").notNull(),
  congregation: varchar("congregation", { length: 255 }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
}, (t) => [
  uniqueIndex("unique_recurring_service_date").on(t.recurringServiceId, t.date, sql`coalesce(${t.hostZoneId}, '00000000-0000-0000-0000-000000000000'::uuid)`),
  uniqueIndex("unique_event_name_date").on(t.name, t.date, sql`coalesce(${t.hostZoneId}, '00000000-0000-0000-0000-000000000000'::uuid)`),
]);
