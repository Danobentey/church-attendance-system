import {
  pgTable,
  uuid,
  varchar,
  integer,
  date,
  timestamp,
  unique,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { recurringServices } from "./recurring_services";
import { eventCategoryEnum } from "./enums";

export const events = pgTable("events", {
  id: uuid("id").defaultRandom().primaryKey(),
  recurringServiceId: uuid("recurring_service_id").references(() => recurringServices.id),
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
  unique("unique_recurring_service_date").on(t.recurringServiceId, t.date),
  uniqueIndex("unique_event_name_date").on(t.name, t.date),
]);
