import { z } from 'zod';
export const PROTOCOL = 1;
export const kinds = ['zones','users','guests','recurring_services','events','church_config'] as const;
export type Kind = typeof kinds[number];
export type Row = Record<string, string | number | boolean | null | number[] | string[]>;
export const columns: Record<Kind, string[]> = {
 zones: ['id','name','abbreviation','congregation','email','address'],
 users: ['id','email','phone_number','first_name','last_name','full_name','address','date_of_birth','next_of_kin','role','zone_id','zone_identifier','status'],
 guests: ['id','first_name','last_name','email','phone_number','congregation','address'],
 recurring_services: ['id','name','category','weekdays','per_zone','active'],
 events: ['id','recurring_service_id','host_zone_id','name','category','weekday','date','congregation'],
 church_config: ['id','church_name','address','contact_info','logo_url','services_initialized','default_service_id','default_service_name','recurring_service_names'],
};
export const dateOnly=(value:unknown)=>value instanceof Date?value.toISOString().slice(0,10):String(value).slice(0,10);
export function project(kind: Kind, row: Record<string, unknown>): Row {
 return Object.fromEntries(columns[kind].map(key => [key, (key==='date'||key==='date_of_birth')&&row[key]?dateOnly(row[key]):row[key] ?? null])) as Row;
}
export function equivalent(a: Row | null, b: Row | null): boolean {
 if (!a || !b) return a === b;
 return Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(key => JSON.stringify(a[key]) === JSON.stringify(b[key]));
}
const row = z.record(z.string(), z.union([z.string(),z.number(),z.boolean(),z.null(),z.array(z.number()),z.array(z.string())]));
export const changeSchema = z.object({ id:z.uuid(), kind:z.enum(kinds), rowId:z.uuid(), operation:z.enum(['save','delete']), base:row.nullable(), payload:row.nullable() });
export const attendanceSchema = z.object({ id:z.uuid(), userId:z.uuid().nullable(), guestId:z.uuid().nullable(), zoneId:z.uuid(), homeZoneId:z.uuid().nullable(),
 timestamp:z.iso.datetime({offset:true}), attendanceType:z.enum(['in_person','online']),
 event:z.object({id:z.uuid().nullable(), recurringServiceId:z.uuid().nullable(),hostZoneId:z.uuid().nullable(),date:z.iso.date()})
}).refine(r => Boolean(r.userId) !== Boolean(r.guestId), 'Select exactly one person');
export type Change = z.infer<typeof changeSchema>;
export type Upload = z.infer<typeof attendanceSchema>;
export type ChangeResult = { id:string; ok:boolean; error?:string; remote?:Row|null };
export const snapshotSchema=z.object({protocol:z.literal(PROTOCOL), rows:z.object(Object.fromEntries(kinds.map(kind=>[kind,z.array(row).max(10000)])) as Record<Kind,z.ZodArray<typeof row>>), attendance:z.array(row).max(10000)});
export type Snapshot = z.infer<typeof snapshotSchema>;
export function productionOrigin(value=process.env.SYNC_SUPABASE_URL??'') {
 const url=new URL(value);
 if(url.protocol!=='https:' || !/^[a-z0-9-]+\.supabase\.co$/.test(url.hostname) || url.port || url.username || url.password || url.pathname!=='/' || url.search || url.hash)throw new Error('Enter the production Supabase HTTPS project URL.');
 if(process.env.SYNC_SUPABASE_URL && url.origin!==new URL(process.env.SYNC_SUPABASE_URL).origin)throw new Error('Use the configured production Supabase project.');
 return url.origin;
}
