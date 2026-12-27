import { readJson } from '@/app/lib/sync/http';
import { NextRequest,NextResponse } from 'next/server';
import { timingSafeEqual,createHash } from 'node:crypto';
import { z } from 'zod';
import { getProfile } from '@/app/lib/auth';
import { syncSql } from '@/app/lib/sync/database';
import { connect,runSync,syncStatus,resolveConflict } from '@/app/lib/sync/local';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=300;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});
const isDesktop=()=>process.env.DESKTOP_MODE==='1';
function worker(request:NextRequest){
 const key=process.env.DESKTOP_SYNC_KEY;
 if(!key)return false;
 const digest=(s:string)=>createHash('sha256').update(s).digest();
 return timingSafeEqual(digest(request.headers.get('authorization')??''),digest(`Bearer ${key}`));
}
export async function GET(){
 if(!isDesktop())return reply({error:'Local sync settings are only available in the desktop app.'},403);
 const profile=await getProfile();if(profile?.role!=='admin')return reply({error:'Administrator required.'},403);
 try{return reply(await syncStatus(syncSql));}catch{return reply({error:'Restart the desktop launcher to apply the sync database upgrade.'},503);}
}
const schema=z.discriminatedUnion('action',[
 z.object({action:z.literal('pair'),email:z.email().max(255),password:z.string().min(1).max(128),name:z.string().trim().min(1).max(80),projectUrl:z.url().max(255),publicKey:z.string().min(20).max(2048)}),
 z.object({action:z.literal('run')}),z.object({action:z.literal('pause')}),z.object({action:z.literal('resume')}),
 z.object({action:z.literal('retry-attendance'),id:z.uuid()}),
 z.object({action:z.literal('resolve'),id:z.uuid(),choice:z.enum(['local','production'])})
]);
export async function POST(request:NextRequest){
 if(!isDesktop())return reply({error:'Local sync is unavailable here.'},403);
 const trustedWorker=worker(request);
 const profile=trustedWorker?null:await getProfile();
 if(!trustedWorker&&profile?.role!=='admin')return reply({error:'Administrator required.'},403);
 if(!trustedWorker&&request.headers.get('origin')!==request.nextUrl.origin)return reply({error:'Same-origin request required.'},403);
 try{
  const input=schema.safeParse(await readJson(request,4096));if(!input.success)return reply({error:'Invalid sync request.'},400);
  const data=input.data;
  if(trustedWorker&&data.action!=='run')return reply({error:'Background worker cannot manage sync settings.'},403);
  if(data.action==='pair')await connect(syncSql,profile!.id,data.email,data.password,data.name,data.projectUrl,data.publicKey);
  if(data.action==='pause'||data.action==='resume')await syncSql`update sync_local_state set enabled=${data.action==='resume'} where id`;
  if(data.action==='resolve')await resolveConflict(syncSql,data.id,data.choice);
  if(data.action==='retry-attendance')await syncSql`update sync_outbox set status='pending',last_error=null where attendance_id=${data.id} and status='conflict'`;
  if(data.action==='run')return reply(await runSync(syncSql));
  return reply({ok:true});
 }catch(error){return reply({error:error instanceof Error?error.message:'Sync failed. Local work is retained.'},400);}
}
