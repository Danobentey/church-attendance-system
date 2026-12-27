import postgres from 'postgres';
export const syncSql=postgres(process.env.DATABASE_URL!,{max:2,prepare:false});
