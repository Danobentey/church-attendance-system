import { pgTable, boolean, uuid, varchar, text, timestamp } from "drizzle-orm/pg-core";

import { recurringServices } from "./recurring_services";

export const churchConfig = pgTable("church_config", {
  id: uuid("id").defaultRandom().primaryKey(),
  churchName: varchar("church_name", { length: 255 }),
  address: text("address"),
  contactInfo: text("contact_info"),
  logoUrl: text("logo_url"),
  servicesInitialized: boolean("services_initialized").notNull().default(false),
  defaultServiceId: uuid("default_service_id").references(() => recurringServices.id),
  defaultServiceName: varchar("default_service_name", { length: 255 }),
  recurringServiceNames: text("recurring_service_names").array(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
}).enableRLS();
