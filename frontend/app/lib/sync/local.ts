import type postgres from 'postgres';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { dateOnly,kinds,project,snapshotSchema,productionOrigin,PROTOCOL,type Kind,type Row,type Change,type Upload,type Snapshot } from './protocol';
import { saveRow } from './records';
type Link={kind:Kind;local_id:string;remote_id:string;baseline?:Row|null};
type State={device_token:string;production_url:string;local_admin_id:string;enabled:boolean;public_anon_key:string};
type Pending={id:string;kind:Kind;row_id:string;operation:'save'|'delete';base:Row|null;base_remote:boolean;payload:Row|null};
const foreign:Partial<Record<Kind,Record<string,Kind>>>={users:{zone_id:'zones'},events:{recurring_service_id:'recurring_services',host_zone_id:'zones'},church_config:{default_service_id:'recurring_services'}};
const lookup=(links:Link[],kind:Kind,id:unknown,direction:'local'|'remote'):string|null=>{
 if(!id)return null;
 const link=links.find(l=>l.kind===kind&&(direction==='remote'?l.local_id===id:l.remote_id===id));
 return link?(direction==='remote'?link.remote_id:link.local_id):String(id);
};
function translate(links:Link[],kind:Kind,row:Row,direction:'local'|'remote',staffEmails=new Set<string>()):Row{
 const result=project(kind,row);result.id=lookup(links,kind,row.id,direction);
 for(const [field,target] of Object.entries(foreign[kind]??{}))result[field]=lookup(links,target,row[field],direction);
 if(kind==='users'&&direction==='remote'&&result.email===null){
  const original=links.find(l=>l.kind===kind&&l.local_id===row.id)?.baseline?.email;
  if(typeof original==='string'&&staffEmails.has(original))result.email=original;
 }
 return result;
}
async function cloudRequest(origin:string,token:string,body?:unknown,query='',publicKey=''){
 const client=createClient(origin,publicKey,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(url,options)=>fetch(url,{...options,redirect:'error',signal:AbortSignal.timeout(45000)})}});
 const request=query?{action:'attendance',after:new URLSearchParams(query.slice(1)).get('after')??'0'}:body??{action:'snapshot'};
 const {data,error}=await client.rpc('desktop_sync_exchange',{device_token:token,request});
 if(error)throw new Error(error.code==='42501'?'Production device access was revoked. Pair again.':'Production Supabase sync is unavailable. Check its migrations and your connection. Local work remains queued.');
 return data;
}
export async function importSnapshot(sql:postgres.Sql,data:Snapshot){
 await sql.begin(async transaction=>{
  const tx=transaction as unknown as postgres.Sql;
  const db=tx as unknown as postgres.Sql;
  await tx`select set_config('church.sync_import','1',true)`;
  const links=await tx<Link[]>`select kind,local_id,remote_id,baseline from sync_links`;
  for(const kind of kinds){
   for(const wire of data.rows[kind]){
    const remote=project(kind,wire);let localId=lookup(links,kind,remote.id,'local')!;
    let existing:Record<string,unknown>|undefined;[existing]=await tx.unsafe(`select * from ${kind} where id=$1 for update`,[localId]);
    if(!existing && !links.some(l=>l.kind===kind&&l.remote_id===remote.id)){
     // Reconcile only exact unique keys, never fuzzy person-name matches.
     if(kind==='zones')[existing]=await tx`select * from zones where name=${remote.name as string} and abbreviation=${remote.abbreviation as string} for update`;
     if(kind==='recurring_services')[existing]=await tx`select * from recurring_services where lower(trim(name))=lower(trim(${remote.name as string})) for update`;
     if(kind==='church_config')[existing]=await tx`select * from church_config order by created_at limit 1 for update`;
     if(kind==='users'&&remote.zone_identifier){
      const [collision]=await tx`select id from users where zone_identifier=${remote.zone_identifier as string}`;
      if(collision)throw new Error('Member identifiers overlap between this computer and production. Reconcile the local duplicate before syncing; identities have not been merged.');
     }
     if(existing)localId=String(existing.id);
    }
    if(kind==='events'&&!existing){
     const event=translate(links,kind,remote,'local');
     const [same]=await tx`select * from events where name=${event.name as string} and date=${event.date as string} and host_zone_id is not distinct from ${event.host_zone_id as string|null}::uuid for update`;
     if(same){existing=same;localId=String(same.id);}
    }
    if(kind==='users'&&existing&&existing.role!=='member')throw new Error('A production member ID collides with a local staff account. No account was replaced.');
    if(!links.some(l=>l.kind===kind&&l.remote_id===remote.id))links.push({kind,local_id:localId,remote_id:String(remote.id)});
    const [pending]=await tx`select id from sync_changes where kind=${kind} and row_id=${localId} and status in ('pending','conflict') limit 1`;
    if(pending){await tx`insert into sync_links(kind,local_id,remote_id,baseline) values(${kind},${localId},${remote.id as string},${tx.json(remote)}) on conflict(kind,local_id) do nothing`;continue;}
    const local=translate(links,kind,remote,'local');local.id=localId;
    if(kind==='users'&&local.email){
     const [staff]=await tx`select id from users where email=${local.email as string} and role<>'member' and id<>${localId}`;
     if(staff)local.email=null; // Keep a distinct member; never replace local login credentials.
    }

    await saveRow(db,kind,local);
    await tx`insert into sync_links(kind,local_id,remote_id,baseline) values(${kind},${localId},${remote.id as string},${tx.json(remote)}) on conflict(kind,local_id) do update set remote_id=excluded.remote_id,baseline=excluded.baseline`;
   }
  }
  // A complete snapshot also conveys deletions. FK constraints preserve local dependent work.
  for(const kind of [...kinds].reverse()){
   const present=new Set(data.rows[kind].map(r=>String(r.id)));
   for(const link of links.filter(l=>l.kind===kind&&!present.has(l.remote_id))){
    const [pending]=await tx`select id from sync_changes where kind=${kind} and row_id=${link.local_id} and status in ('pending','conflict') limit 1`;
    if(pending)continue;
    await tx.unsafe(`delete from ${kind} where id=$1`,[link.local_id]);
    await tx`delete from sync_links where kind=${kind} and local_id=${link.local_id}`;
   }
  }

 });
}
async function importAttendance(sql:postgres.Sql,records:Snapshot['attendance'],adminId:string,cursor:string){
 await sql.begin(async transaction=>{
  const tx=transaction as unknown as postgres.Sql;
  await tx`select set_config('church.sync_import','1',true)`;
  const links=await tx<Link[]>`select kind,local_id,remote_id,baseline from sync_links`;
  for(const record of records){
   const eventId=lookup(links,'events',record.event_id,'local');
   if(!eventId)continue;
   await tx`insert into attendance(id,event_id,user_id,guest_id,zone_id,home_zone_id,attendance_type,timestamp,recorded_by)
    values(${String(record.id)},${eventId},${lookup(links,'users',record.user_id,'local')},${lookup(links,'guests',record.guest_id,'local')},${lookup(links,'zones',record.zone_id,'local')},${lookup(links,'zones',record.home_zone_id,'local')},${String(record.attendance_type)},${String(record.timestamp)},${adminId}) on conflict do nothing`;
  }
  await tx`update sync_local_state set attendance_cursor=${cursor} where id`;
 });
}
export async function connect(sql:postgres.Sql,adminId:string,email:string,password:string,name:string,projectUrl:string,publicKey:string){
 const origin=productionOrigin(projectUrl);
 const [existing]=await sql`select production_url from sync_local_state where id`;
 if(existing?.production_url&&existing.production_url!==origin)throw new Error('This local database is already linked to another production endpoint. Use a separate installation to prevent mixing church data.');
 if(publicKey.startsWith('sb_secret_'))throw new Error('Use a public publishable or anon key, never a secret key.');
 if(!publicKey.startsWith('sb_publishable_')){
  let role='';try{role=JSON.parse(Buffer.from(publicKey.split('.')[1],'base64url').toString()).role;}catch{}
  if(role!=='anon')throw new Error('Use the project’s public publishable or anon key.');
 }
 const auth=createClient(origin,publicKey,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(url,options)=>fetch(url,{...options,redirect:'error',signal:AbortSignal.timeout(30000)})}});
 const {data,error}=await auth.auth.signInWithPassword({email,password});
 if(error||!data.session)throw new Error('Production Supabase sign-in failed. Use an active production administrator account.');
 try{
  const result=await auth.rpc('desktop_sync_pair',{device_name:name});
  if(result.error)throw new Error('Supabase pairing failed. Apply the sync database migrations and use an active production administrator.');
  const paired=z.object({id:z.uuid(),token:z.string().regex(/^[a-f0-9]{64}$/)}).parse(result.data);
  await sql`insert into sync_local_state(id,production_url,device_token,device_id,local_admin_id,public_anon_key,enabled) values(true,${origin},${paired.token},${paired.id},${adminId},${publicKey},true)
   on conflict(id) do update set production_url=excluded.production_url,public_anon_key=excluded.public_anon_key,device_token=excluded.device_token,device_id=excluded.device_id,local_admin_id=excluded.local_admin_id,enabled=true,last_error=null,attendance_cursor='0'`;
 }finally{await auth.auth.signOut().catch(()=>{});}
}
export async function syncStatus(sql:postgres.Sql){
 const [state]=await sql`select enabled,production_url,device_id,last_success,last_error from sync_local_state where id`;
 const [counts]=await sql`select (select count(*)::int from sync_changes where status='pending')+(select count(*)::int from sync_outbox where status='pending') as pending,
 (select count(*)::int from sync_changes where status='conflict')+(select count(*)::int from sync_outbox where status='conflict') as conflicts`;
 const conflicts=await sql`select id,kind,row_id,payload,conflict_remote,last_error from sync_changes where status='conflict' order by sequence limit 50`;
 const attendanceConflicts=await sql`select attendance_id as id,last_error from sync_outbox where status='conflict' limit 50`;
 return {enabled:state?.enabled??false,productionUrl:state?.production_url??process.env.SYNC_SUPABASE_URL??'',deviceId:state?.device_id,lastSuccess:state?.last_success,lastError:state?.last_error,...counts,conflictsList:conflicts,attendanceConflicts};
}
const pushResponse=z.object({protocol:z.literal(PROTOCOL),changes:z.array(z.object({id:z.uuid(),ok:z.boolean(),error:z.string().optional(),remote:z.record(z.string(),z.unknown()).nullable().optional()})),attendance:z.array(z.object({id:z.uuid(),ok:z.boolean(),remoteId:z.uuid().optional(),error:z.string().optional()}))});
export async function runSync(sql:postgres.Sql,send:typeof cloudRequest=cloudRequest){
 const reserved=await sql.reserve();
 try{
  const [lock]=await reserved`select pg_try_advisory_lock(hashtext('desktop-sync-cycle')) as acquired`;
  if(!lock.acquired)return {busy:true};
  const [state]=await sql<State[]>`select * from sync_local_state where id`;
  if(!state?.enabled||!state.device_token)return {disabled:true};
  productionOrigin(state.production_url);
  const pull=async()=>{
   await importSnapshot(sql,snapshotSchema.parse(await send(state.production_url,state.device_token,undefined,'',state.public_anon_key)));
   for(let page=0;page<20;page++){
    const [checkpoint]=await sql`select attendance_cursor from sync_local_state where id`;
    const data=z.object({protocol:z.literal(PROTOCOL),cursor:z.string().regex(/^\d{1,18}$/),attendance:z.array(z.record(z.string(),z.union([z.string(),z.number(),z.null()]))).max(500),more:z.boolean()}).parse(await send(state.production_url,state.device_token,undefined,`?attendance=1&after=${checkpoint.attendance_cursor}`,state.public_anon_key));
    await importAttendance(sql,data.attendance,state.local_admin_id,data.cursor);
    if(!data.more)break;
   }
  };
  await pull();
  // Existing pre-sync member/guest/zone data are retained and explicitly queued as new records.
  for(const kind of ['zones','users','guests'] as const){
   await sql.unsafe(`insert into sync_changes(kind,row_id,operation,payload)
    select $1,t.id,'save',to_jsonb(t) from ${kind} t where ${kind==='users'?"t.role='member' and ":''}
    not exists(select 1 from sync_links l where l.kind=$1 and l.local_id=t.id)
    and not exists(select 1 from sync_changes c where c.kind=$1 and c.row_id=t.id)`,[kind]);
  }
  for(let batch=0;batch<10;batch++){
   const links=await sql<Link[]>`select kind,local_id,remote_id,baseline from sync_links`;
   const pending=await sql<Pending[]>`select * from sync_changes where status='pending' order by sequence limit 50`;
   const staffEmails=new Set((await sql`select email from users where role<>'member' and email is not null`).map(r=>String(r.email)));
   const changes:Change[]=pending.map(c=>({id:c.id,kind:c.kind,rowId:lookup(links,c.kind,c.row_id,'remote')!,operation:c.operation,
    base:c.base?(c.base_remote?c.base:translate(links,c.kind,c.base,'remote',staffEmails)):null,payload:c.payload?translate(links,c.kind,c.payload,'remote',staffEmails):null}));
   const rows=changes.length?[]:await sql`select a.*,e.recurring_service_id,e.host_zone_id,e.date from sync_outbox o join attendance a on a.id=o.attendance_id join events e on e.id=a.event_id where o.status='pending' order by a.created_at,a.id limit 50`;
   const attendance:Upload[]=rows.map(a=>({id:a.id,userId:lookup(links,'users',a.user_id,'remote'),guestId:lookup(links,'guests',a.guest_id,'remote'),zoneId:lookup(links,'zones',a.zone_id,'remote')!,homeZoneId:lookup(links,'zones',a.home_zone_id,'remote'),timestamp:new Date(a.timestamp).toISOString(),attendanceType:a.attendance_type,
    event:{id:links.find(l=>l.kind==='events'&&l.local_id===a.event_id)?.remote_id??null,recurringServiceId:lookup(links,'recurring_services',a.recurring_service_id,'remote'),hostZoneId:lookup(links,'zones',a.host_zone_id,'remote'),date:dateOnly(a.date)}}));
   if(!changes.length&&!attendance.length)break;
   const result=pushResponse.parse(await send(state.production_url,state.device_token,{action:'push',protocol:PROTOCOL,changes,attendance},'',state.public_anon_key));
   for(const item of result.changes){
    const source=pending.find(p=>p.id===item.id);if(!source)throw new Error('Unexpected production acknowledgement.');
    await sql`update sync_changes set status=${item.ok?'uploaded':'conflict'},last_error=${item.error??null},conflict_remote=${item.remote?sql.json(item.remote as postgres.JSONValue):null} where id=${item.id}`;
    if(item.ok&&source.payload){const sent=changes.find(c=>c.id===item.id)!;await sql`insert into sync_links(kind,local_id,remote_id,baseline) values(${source.kind},${source.row_id},${sent.rowId},${sql.json(sent.payload as postgres.JSONValue)}) on conflict(kind,local_id) do update set baseline=excluded.baseline,remote_id=excluded.remote_id`;}
   }
   for(const item of result.attendance){
    if(!attendance.some(a=>a.id===item.id)||item.ok&&!item.remoteId)throw new Error('Invalid attendance acknowledgement.');
    await sql`update sync_outbox set status=${item.ok?'uploaded':'conflict'},remote_id=${item.remoteId??null},last_error=${item.error??null},updated_at=now() where attendance_id=${item.id}`;
   }
  }
  await pull();
  await sql`update sync_local_state set last_success=now(),last_error=null where id`;
  return {ok:true};
 }catch(error){
  const message=error instanceof Error&&/Production|production|snapshot|record|account|endpoint|revoked/i.test(error.message)?error.message:'Sync could not complete. Local changes remain queued; check your connection and production data.';
  await sql`update sync_local_state set last_error=${message} where id`;
  throw new Error(message);
 }finally{await reserved`select pg_advisory_unlock(hashtext('desktop-sync-cycle'))`.catch(()=>{});reserved.release();}
}
export async function resolveConflict(sql:postgres.Sql,id:string,choice:'local'|'production'){
 await sql.begin(async transaction=>{
  const tx=transaction as unknown as postgres.Sql;
  const [change]=await tx`select * from sync_changes where id=${id} and status='conflict' for update`;
  if(!change)throw new Error('Conflict not found.');
  if(choice==='production'){
   if(!kinds.includes(change.kind))throw new Error('Unsupported record type.');
   await tx`select set_config('church.sync_import','1',true)`;
   if(change.conflict_remote){
    const links=await tx<Link[]>`select kind,local_id,remote_id,baseline from sync_links`;
    const row=translate(links,change.kind,change.conflict_remote,'local');row.id=change.row_id;
    await saveRow(tx,change.kind,row);
   }else await tx.unsafe(`delete from ${change.kind} where id=$1`,[change.row_id]);
   await tx`update sync_changes set status='discarded' where kind=${change.kind} and row_id=${change.row_id} and status in ('pending','conflict')`;
  }
  else{
   // Rebase the latest local version, retaining old operations for audit.
   const [latest]=await tx`select * from sync_changes where kind=${change.kind} and row_id=${change.row_id} and status in ('pending','conflict') order by sequence desc limit 1`;
   await tx`update sync_changes set status='discarded' where kind=${change.kind} and row_id=${change.row_id} and status in ('pending','conflict')`;
   await tx`insert into sync_changes(id,kind,row_id,operation,base,base_remote,payload) values(${randomUUID()},${change.kind},${change.row_id},${latest.operation},${change.conflict_remote?tx.json(change.conflict_remote):null},true,${latest.payload?tx.json(latest.payload):null})`;
  }
 });
}
