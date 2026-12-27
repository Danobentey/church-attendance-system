/** Isolated two-database sync integration. No development/production data are used. */
import postgres from '../../frontend/node_modules/postgres';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { resolve,join } from 'node:path';
import { mkdtempSync,readFileSync,writeFileSync,mkdirSync,copyFileSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { initializeDesktopSync } from './local-sync-state';
import { migrateDatabase } from '../../backend/src/db/migrate-database';
import { createHash } from 'node:crypto';
import { importSnapshot,runSync,resolveConflict,syncStatus } from '../../frontend/app/lib/sync/local';
import { attendanceSchema,productionOrigin,snapshotSchema } from '../../frontend/app/lib/sync/protocol';
import { churchDate } from '../../frontend/app/lib/church-date';
const name=`church-sync-test-${randomUUID()}`;
const migrationDirectory=mkdtempSync(join(tmpdir(),'church-sync-migrations-'));
const password=randomUUID();let cloud:ReturnType<typeof postgres>|undefined,local:ReturnType<typeof postgres>|undefined;
const docker=(args:string[])=>execFileSync('docker',args,{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
const json=<T>(value:T):T=>JSON.parse(JSON.stringify(value));
async function pairDevice(db:ReturnType<typeof postgres>,owner:string,name:string){
 return db.begin(async transaction=>{
  const tx=transaction as unknown as ReturnType<typeof postgres>;
  await tx`select set_config('request.jwt.claim.sub',${owner},true)`;
  await tx.unsafe('set local role authenticated');
  const [row]=await tx`select desktop_sync_pair(${name}) as data`;return row.data;
 });
}
async function exchange(db:ReturnType<typeof postgres>,token:string,request:object){
 return db.begin(async transaction=>{
  const tx=transaction as unknown as ReturnType<typeof postgres>;
  await tx.unsafe('set local role anon');
  const [row]=await tx`select desktop_sync_exchange(${token},${tx.json(request)}) as data`;return row.data;
 });
}
async function authenticateDevice(db:ReturnType<typeof postgres>,token:string){
 const digest=createHash('sha256').update(token).digest('hex');
 const [device]=await db`select id,owner_id from sync_devices where token_hash=${digest} and revoked_at is null`;return device??null;
}
let testDeviceToken='';
async function snapshot(db:ReturnType<typeof postgres>){return exchange(db,testDeviceToken,{action:'snapshot'});}
async function acceptAttendance(db:ReturnType<typeof postgres>,device:{id:string},item:unknown){
 const token=device.id===testDeviceId?testDeviceToken:secondDeviceToken;
 const result=await exchange(db,token,{action:'push',protocol:1,changes:[],attendance:[item]});
 if(!result.attendance[0].ok)throw new Error(result.attendance[0].error);return result.attendance[0];
}
let testDeviceId='',secondDeviceToken='';
async function main(){
 try{
  docker(['run','--rm','-d','--name',name,'-e',`POSTGRES_PASSWORD=${password}`,'-e',`AUTH_DB_PASSWORD=${password}`,'-v',`${resolve('desktop/database/init-auth.sql')}:/docker-entrypoint-initdb.d/10-auth.sql:ro`,'-p','127.0.0.1::5432','postgres:17.6-alpine']);
  const port=docker(['port',name,'5432/tcp']).split(':').at(-1);
  cloud=postgres(`postgresql://postgres:${password}@127.0.0.1:${port}/postgres`,{max:4,onnotice:()=>{}});
  for(let attempt=0;attempt<60;attempt++){try{const [ready]=await cloud`select to_regnamespace('auth') as ready`;if(ready.ready)break;}catch{}await new Promise(r=>setTimeout(r,500));}
  await cloud.unsafe('create database sync_local template postgres');
  local=postgres(`postgresql://postgres:${password}@127.0.0.1:${port}/sync_local`,{max:4,onnotice:()=>{}});
  const journal=JSON.parse(readFileSync('backend/drizzle/meta/_journal.json','utf8'));
  journal.entries=journal.entries.filter((entry:{idx:number})=>entry.idx<=11);
  mkdirSync(join(migrationDirectory,'meta'));writeFileSync(join(migrationDirectory,'meta/_journal.json'),JSON.stringify(journal));
  for(const entry of journal.entries)copyFileSync(resolve('backend/drizzle',entry.tag+'.sql'),join(migrationDirectory,entry.tag+'.sql'));
  await migrateDatabase(cloud,migrationDirectory);
  const installationConnection=await cloud.reserve();
  try{await installationConnection.unsafe(readFileSync('docs/sql/enable-supabase-sync.sql','utf8'));}finally{installationConnection.release();}
  await migrateDatabase(cloud,resolve('backend/drizzle')); // The SQL Editor script records a reusable migration ledger.
  await migrateDatabase(local,resolve('backend/drizzle'));
  // Match production: migration and application clients are separate (Drizzle customizes JSON serializers).
  await cloud.end();await local.end();
  cloud=postgres(`postgresql://postgres:${password}@127.0.0.1:${port}/postgres`,{max:4,onnotice:()=>{}});
  local=postgres(`postgresql://postgres:${password}@127.0.0.1:${port}/sync_local`,{max:4,onnotice:()=>{}});
  const owner=randomUUID(),admin=randomUUID(),zone=randomUUID(),member=randomUUID(),guest=randomUUID();
  await cloud`insert into users(id,first_name,role) values(${owner},'Cloud Admin','admin')`;
  await local`insert into users(id,first_name,role,email) values(${admin},'Local Admin','admin','same-person@example.test')`;
  await local`insert into sync_local_state(id,local_admin_id) values(true,${admin})`;
  await cloud`insert into zones(id,name,abbreviation) values(${zone},'Sync Test Zone','SYN')`;
  await cloud`insert into users(id,first_name,full_name,role,zone_id,email) values(${member},'First','First Member','member',${zone},'same-person@example.test')`;
  await cloud`insert into guests(id,first_name,last_name) values(${guest},'First','Guest')`;
  await assert.rejects(cloud.begin(async transaction=>{
   const tx=transaction as unknown as ReturnType<typeof postgres>;await tx.unsafe('set local role anon');
   await tx`select desktop_sync_pair('Unauthorized')`;
  }));
  await assert.rejects(cloud.begin(async transaction=>{
   const tx=transaction as unknown as ReturnType<typeof postgres>;await tx`select set_config('request.jwt.claim.sub',${member},true)`;await tx.unsafe('set local role authenticated');
   await tx`select desktop_sync_pair('Member cannot pair')`;
  }),/administrator/);
  const paired=await pairDevice(cloud,owner,'Disposable integration device');testDeviceToken=paired.token;testDeviceId=paired.id;
  const device=(await authenticateDevice(cloud,paired.token))!;assert.ok(device);
  assert.equal(await authenticateDevice(cloud,'bad-token'),null);
  await assert.rejects(exchange(cloud,'bad-token',{action:'snapshot'}),/Invalid sync request/);
  await assert.rejects(cloud.begin(async transaction=>{const tx=transaction as unknown as ReturnType<typeof postgres>;await tx.unsafe('set local role anon');await tx`select desktop_sync_columns('users')`;}));
  await local`update sync_local_state set device_token=${paired.token},device_id=${paired.id},enabled=true,production_url=${productionOrigin('https://test-project.supabase.co')} where id`;
  let failAfterCommit=false;
  const transport=async(_origin:string,token:string,body?:unknown,query='')=>{
   let request:object;
   if(query)request={action:'attendance',after:new URLSearchParams(query.slice(1)).get('after')??'0'};
   else request=body as object??{action:'snapshot'};
   const result=await exchange(cloud!,token,request);
   if(failAfterCommit&&body){failAfterCommit=false;throw new Error('Production connection dropped after commit.');}
   return json(result);
  };
  await importSnapshot(local,snapshotSchema.parse(json(await snapshot(cloud))),admin);
  assert.equal((await local`select count(*)::int as n from sync_changes`)[0].n,0,'imports must not echo back');
  let releaseEdit=()=>{},notifyEdited=()=>{};
  const edited=new Promise<void>(resolve=>{notifyEdited=resolve;});
  const editHold=new Promise<void>(resolve=>{releaseEdit=resolve;});
  const editing=local.begin(async transaction=>{const tx=transaction as unknown as ReturnType<typeof postgres>;await tx`update users set full_name='Concurrent local edit' where id=${member}`;notifyEdited();await editHold;});
  await edited;
  const downloading=importSnapshot(local,snapshotSchema.parse(json(await snapshot(cloud))));
  try{
   let waiting=false;
   for(let attempt=0;attempt<80;attempt++){const [check]=await local`select exists(select 1 from pg_stat_activity where datname='sync_local' and wait_event_type='Lock' and query like '%users%') as waiting`;if(check.waiting){waiting=true;break;}await new Promise(resolve=>setTimeout(resolve,25));}
   assert.ok(waiting,'download must acquire the row lock before deciding whether a local edit is pending');
  }finally{releaseEdit();}
  await editing;await downloading;
  assert.equal((await local`select full_name from users where id=${member}`)[0].full_name,'Concurrent local edit');
  await runSync(local,transport);
  await local`update users set full_name='Edited offline' where id=${member}`;
  await local`update guests set last_name='Edited guest' where id=${guest}`;
  await runSync(local,transport);
  assert.equal((await cloud`select full_name from users where id=${member}`)[0].full_name,'Edited offline');
  assert.equal((await cloud`select last_name from guests where id=${guest}`)[0].last_name,'Edited guest');
  assert.equal((await cloud`select email from users where id=${member}`)[0].email,'same-person@example.test','a local staff email collision must never clear a production member email during unrelated edits');
  console.log('PASS: first download, local edits, guest edits, and no import echo.');
  const event=randomUUID(),date=churchDate();
  await cloud`insert into events(id,name,category,date) values(${event},'Sync smoke service','other',${date})`;
  await runSync(local,transport);
  const capture=randomUUID();
  await local`insert into attendance(id,event_id,user_id,zone_id,home_zone_id,recorded_by) values(${capture},${event},${member},${zone},${zone},${admin})`;
  failAfterCommit=true;await assert.rejects(runSync(local,transport),/connection dropped/);
  assert.equal((await local`select status from sync_outbox where attendance_id=${capture}`)[0].status,'pending');
  await runSync(local,transport);
  assert.equal((await cloud`select count(*)::int as n from attendance where event_id=${event} and user_id=${member}`)[0].n,1);
  const duplicate=attendanceSchema.parse({id:randomUUID(),userId:member,guestId:null,zoneId:zone,homeZoneId:zone,timestamp:new Date().toISOString(),attendanceType:'in_person',event:{id:event,recurringServiceId:null,hostZoneId:null,date}});
  const device2=await pairDevice(cloud,owner,'Second computer');secondDeviceToken=device2.token;
  await acceptAttendance(cloud,(await authenticateDevice(cloud,device2.token))!,duplicate);
  assert.equal((await cloud`select count(*)::int as n from attendance where event_id=${event} and user_id=${member}`)[0].n,1);
  await runSync(local,transport);
  const beforeRestart=(await local`select count(*)::int as n from sync_outbox`)[0].n;
  await initializeDesktopSync(local);
  assert.equal((await local`select count(*)::int as n from sync_outbox`)[0].n,beforeRestart,'restart must not enqueue downloaded production attendance');
  console.log('PASS: durable offline queue, dropped acknowledgement retry, and cross-device attendance deduplication.');
  await local`update users set full_name='Local conflict' where id=${member}`;
  await cloud`update users set full_name='Cloud conflict' where id=${member}`;
  await runSync(local,transport);
  const [conflict]=await local`select id from sync_changes where status='conflict'`;
  assert.ok(conflict);assert.equal((await cloud`select full_name from users where id=${member}`)[0].full_name,'Cloud conflict');
  await resolveConflict(local,conflict.id,'local');await runSync(local,transport);
  assert.equal((await cloud`select full_name from users where id=${member}`)[0].full_name,'Local conflict');
  await local`update guests set last_name='Local guest conflict' where id=${guest}`;
  await cloud`update guests set last_name='Production guest version' where id=${guest}`;
  await runSync(local,transport);
  const [guestConflict]=await local`select id from sync_changes where status='conflict' and kind='guests'`;
  await resolveConflict(local,guestConflict.id,'production');await runSync(local,transport);
  assert.equal((await local`select last_name from guests where id=${guest}`)[0].last_name,'Production guest version');
  const newZone=randomUUID(),newMember=randomUUID(),newGuest=randomUUID(),newEvent=randomUUID(),newSchedule=randomUUID();
  await local`insert into zones(id,name,abbreviation) values(${newZone},'Offline new zone','OFF')`;
  await local`insert into users(id,first_name,role,zone_id) values(${newMember},'Offline Member','member',${newZone})`;
  await local`insert into guests(id,first_name,last_name) values(${newGuest},'Offline','Guest')`;
  await local`insert into recurring_services(id,name,category,weekdays) values(${newSchedule},'Offline schedule','other',array[0,1,2,3,4,5,6])`;
  await local`insert into events(id,name,category,date,recurring_service_id) values(${newEvent},'Offline new event','other',${date},${newSchedule})`;
  await local`insert into attendance(event_id,guest_id,zone_id,recorded_by) values(${newEvent},${newGuest},${newZone},${admin})`;
  await runSync(local,transport);
  assert.equal((await cloud`select count(*)::int as n from attendance where guest_id=${newGuest}`)[0].n,1);
  assert.equal((await cloud`select first_name from users where id=${newMember}`)[0].first_name,'Offline Member');
  await local`delete from users where id=${newMember}`;await runSync(local,transport);
  assert.equal((await cloud`select id from users where id=${newMember}`).length,0);
  console.log('PASS: production conflict resolution, new offline zones/members/guests/schedules/services, guest attendance, and deletions.');
  const remoteDuplicate=randomUUID(),localDuplicate=randomUUID();
  await cloud`insert into users(id,first_name,role,zone_id,zone_identifier) values(${remoteDuplicate},'Production identity','member',${zone},'OVERLAP-001')`;
  await local`insert into users(id,first_name,role,zone_id,zone_identifier) values(${localDuplicate},'Different local identity','member',${zone},'OVERLAP-001')`;
  await assert.rejects(runSync(local,transport),/identities have not been merged/);
  assert.equal((await local`select first_name from users where id=${localDuplicate}`)[0].first_name,'Different local identity');
  await local.begin(async transaction=>{const tx=transaction as unknown as ReturnType<typeof postgres>;await tx`select set_config('church.sync_import','1',true)`;await tx`delete from users where id=${localDuplicate}`;await tx`update sync_changes set status='discarded' where row_id=${localDuplicate}`;});
  await runSync(local,transport);
  const [adminRow]=await cloud`select * from users where id=${owner}`;
  const blocked=await exchange(cloud,paired.token,{action:'push',protocol:1,changes:[{id:randomUUID(),kind:'users',rowId:owner,operation:'delete',base:adminRow,payload:null}],attendance:[]});
  assert.equal(blocked.changes[0].ok,false);
  assert.equal((await cloud`select id from users where id=${owner}`).length,1);
  await cloud`update sync_devices set revoked_at=now() where id=${device.id}`;
  await assert.rejects(runSync(local,transport),/revoked/);
  assert.equal((await syncStatus(local)).enabled,true);
  console.log('PASS: conflicts preserve both versions, explicit resolution, staff protection, and device revocation.');
 }finally{
  await cloud?.end();await local?.end();docker(['rm','-f',name]);rmSync(migrationDirectory,{recursive:true,force:true});
 }
}
main().catch(error=>{console.error(error.stack);process.exitCode=1;});
