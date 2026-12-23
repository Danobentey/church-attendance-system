import { pgTable, varchar, uuid, jsonb, timestamp, primaryKey } from "drizzle-orm/pg-core";

/** Original rows retained by service reconciliation and approved test-data cleanup; server/admin backup access only. */
export const serviceHistoryArchive = pgTable("service_history_archive", {
  sourceTable: varchar("source_table", { length: 50 }).notNull(),
  sourceId: uuid("source_id").notNull(),
  rowData: jsonb("row_data").$type<Record<string, unknown>>().notNull(),
  reason: varchar("reason", { length: 100 }).notNull(),
  archivedAt: timestamp("archived_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.sourceTable, t.sourceId] })]).enableRLS();
