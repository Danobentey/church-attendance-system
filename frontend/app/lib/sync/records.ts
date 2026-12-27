import type postgres from 'postgres';
import { columns,type Kind,type Row } from './protocol';
export async function saveRow(sql:postgres.Sql,kind:Kind,row:Row) {
 const fields=columns[kind];
 await sql.unsafe(`insert into ${kind} (${fields.join(',')}) values (${fields.map((_,i)=>'$'+(i+1)).join(',')}) on conflict(id) do update set ${fields.filter(k=>k!=='id').map(k=>`${k}=excluded.${k}`).join(',')}${['zones','users','events','church_config'].includes(kind)?',updated_at=now()':''}`,
 fields.map(k=>row[k]) as postgres.ParameterOrJSON<never>[]);
}
