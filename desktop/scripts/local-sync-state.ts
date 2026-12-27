import type postgres from '../../backend/node_modules/postgres';
/** Backfill legacy local attendance once, never echo later production downloads. */
export async function initializeDesktopSync(sql:postgres.Sql){
 const installed=await sql`insert into sync_local_state(id) values(true) on conflict do nothing returning id`;
 if(installed.length)await sql`insert into sync_outbox(attendance_id) select id from attendance on conflict do nothing`;
}
