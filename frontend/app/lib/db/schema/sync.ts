import { pgTable,uuid,text,timestamp,boolean,jsonb,bigserial,primaryKey,unique,check } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { users } from './users';
import { attendance } from './attendance';
const time=()=>timestamp('created_at',{withTimezone:true}).notNull().defaultNow();
export const syncDevices=pgTable('sync_devices',{
 id:uuid('id').primaryKey().defaultRandom(),name:text('name').notNull(),tokenHash:text('token_hash').notNull().unique(),ownerId:uuid('owner_id').notNull().references(()=>users.id),createdAt:time(),revokedAt:timestamp('revoked_at',{withTimezone:true})
}).enableRLS();
export const syncLocalState=pgTable('sync_local_state',{
 id:boolean('id').primaryKey().default(true),productionUrl:text('production_url'),deviceToken:text('device_token'),publicAnonKey:text('public_anon_key'),deviceId:uuid('device_id'),localAdminId:uuid('local_admin_id').references(()=>users.id),lastSuccess:timestamp('last_success',{withTimezone:true}),lastError:text('last_error'),attendanceCursor:text('attendance_cursor').notNull().default('0'),enabled:boolean('enabled').notNull().default(false)
},t=>[check('sync_local_state_singleton',sql`${t.id}`)]).enableRLS();
export const syncLinks=pgTable('sync_links',{
 kind:text('kind').notNull(),localId:uuid('local_id').notNull(),remoteId:uuid('remote_id').notNull(),baseline:jsonb('baseline')
},t=>[primaryKey({columns:[t.kind,t.localId]}),unique('sync_links_remote_unique').on(t.kind,t.remoteId)]).enableRLS();
export const syncOutbox=pgTable('sync_outbox',{
 attendanceId:uuid('attendance_id').primaryKey().references(()=>attendance.id,{onDelete:'restrict'}),status:text('status').notNull().default('pending'),lastError:text('last_error'),remoteId:uuid('remote_id'),updatedAt:timestamp('updated_at',{withTimezone:true}).notNull().defaultNow()
},t=>[check('sync_outbox_status_check',sql`${t.status} in ('pending','uploaded','conflict')`)]).enableRLS();
export const syncReceipts=pgTable('sync_receipts',{
 deviceId:uuid('device_id').notNull().references(()=>syncDevices.id),sourceId:uuid('source_id').notNull(),attendanceId:uuid('attendance_id').notNull().references(()=>attendance.id),payloadHash:text('payload_hash').notNull(),capturedAt:timestamp('captured_at',{withTimezone:true}).notNull(),receivedAt:timestamp('received_at',{withTimezone:true}).notNull().defaultNow()
},t=>[primaryKey({columns:[t.deviceId,t.sourceId]})]).enableRLS();
export const syncChanges=pgTable('sync_changes',{
 id:uuid('id').primaryKey().defaultRandom(),sequence:bigserial('sequence',{mode:'number'}).unique(),kind:text('kind').notNull(),rowId:uuid('row_id').notNull(),operation:text('operation').notNull(),base:jsonb('base'),baseRemote:boolean('base_remote').notNull().default(false),payload:jsonb('payload'),status:text('status').notNull().default('pending'),lastError:text('last_error'),conflictRemote:jsonb('conflict_remote'),createdAt:time()
},t=>[check('sync_change_operation_check',sql`${t.operation} in ('save','delete')`),check('sync_change_status_check',sql`${t.status} in ('pending','uploaded','conflict','discarded')`)]).enableRLS();
export const syncChangeReceipts=pgTable('sync_change_receipts',{
 deviceId:uuid('device_id').notNull().references(()=>syncDevices.id),sourceId:uuid('source_id').notNull(),payloadHash:text('payload_hash').notNull(),receivedAt:timestamp('received_at',{withTimezone:true}).notNull().defaultNow()
},t=>[primaryKey({columns:[t.deviceId,t.sourceId]})]).enableRLS();

export const syncAttendanceFeed=pgTable('sync_attendance_feed',{
 sequence:bigserial('sequence',{mode:'number'}).primaryKey(),attendanceId:uuid('attendance_id').notNull().unique().references(()=>attendance.id)
}).enableRLS();
