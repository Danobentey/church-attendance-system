import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { project,equivalent,attendanceSchema,changeSchema } from '../app/lib/sync/protocol';
import { readJson } from '../app/lib/sync/http';
test('sync normalizes calendar dates and exposes only approved record fields',()=>{
 const row=project('events',{id:randomUUID(),date:new Date('2026-12-27T00:00:00Z'),name:'Sunday',private_secret:'never synchronize'});
 assert.equal(row.date,'2026-12-27');assert.equal('private_secret' in row,false);
 assert.ok(equivalent(row,{...row}));assert.equal(equivalent(row,{...row,name:'Changed elsewhere'}),false);
});
test('sync rejects ambiguous attendance and unknown change tables',()=>{
 const item={id:randomUUID(),userId:randomUUID(),guestId:randomUUID(),zoneId:randomUUID(),homeZoneId:null,timestamp:new Date().toISOString(),attendanceType:'in_person',event:{id:randomUUID(),recurringServiceId:null,hostZoneId:null,date:'2026-12-27'}};
 assert.equal(attendanceSchema.safeParse(item).success,false);
 assert.equal(attendanceSchema.safeParse({...item,guestId:null}).success,true);
 assert.equal(changeSchema.safeParse({id:randomUUID(),kind:'auth.users',rowId:randomUUID(),operation:'delete',base:null,payload:null}).success,false);
});
test('public sync requests enforce a byte limit without Content-Length',async()=>{
 await assert.rejects(readJson(new Request('https://example.test',{method:'POST',body:JSON.stringify({value:'x'.repeat(200)})}),20),/too large/);
 assert.deepEqual(await readJson(new Request('https://example.test',{method:'POST',body:'{"ok":true}'}),100),{ok:true});
});
