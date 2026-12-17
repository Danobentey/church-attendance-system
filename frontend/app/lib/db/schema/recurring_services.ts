import { sql } from "drizzle-orm";
import { pgTable, uuid, varchar, integer, boolean, timestamp, uniqueIndex, check, pgPolicy } from "drizzle-orm/pg-core";
import { eventCategoryEnum } from "./enums";

export const recurringServices = pgTable("recurring_services", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 200 }).notNull(),
  category: eventCategoryEnum("category").notNull().default("church_service"),
  weekdays: integer("weekdays").array().notNull(),
  perZone: boolean("per_zone").notNull().default(false),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  pgPolicy("recurring_services_read", { for: "select", to: "authenticated", using: sql`public.get_my_role() IN ('admin', 'secretariat', 'zonal_leader')` }),
  pgPolicy("recurring_services_admin", { for: "all", to: "authenticated", using: sql`public.get_my_role() = 'admin'`, withCheck: sql`public.get_my_role() = 'admin'` }),
  uniqueIndex("recurring_service_name_unique").on(sql`lower(trim(${t.name}))`),
  check("recurring_service_valid_days", sql`cardinality(${t.weekdays}) > 0 AND ${t.weekdays} <@ ARRAY[0,1,2,3,4,5,6] AND array_position(${t.weekdays}, NULL) IS NULL`),
]).enableRLS();
