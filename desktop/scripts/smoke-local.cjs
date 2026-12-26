// Disposable real-stack integration test. Never use a developer/church data directory.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { createRequire } = require('node:module');
const { LocalRuntime } = require('../src/local-runtime.cjs');
const frontendRequire = createRequire(path.resolve(__dirname, '../../frontend/package.json'));
const postgres = frontendRequire('postgres');
const { createServerClient } = frontendRequire('@supabase/ssr');

async function main() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'church-installer-smoke-'));
  const runtime = new LocalRuntime({ dataDirectory: directory, resourcesDirectory: path.resolve(__dirname, '../staging'), progress: value => console.log(value) });
  let database;
  try {
    const initial = await runtime.start(); assert.equal(initial.needsAdmin, true);
    // Node's auth client bypasses browser CORS checks, so exercise preflight explicitly.
    const preflight = await fetch(`${runtime.environment.SUPABASE_URL}/auth/v1/token?grant_type=password`, {
      method: 'OPTIONS', headers: { Origin: 'http://127.0.0.1:3417',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'apikey,authorization,content-type,x-client-info,x-supabase-api-version' },
    });
    assert.equal(preflight.status, 204);
    assert.ok(['*', 'http://127.0.0.1:3417'].includes(preflight.headers.get('access-control-allow-origin')));
    assert.ok(preflight.headers.get('access-control-allow-headers')?.toLowerCase().split(',').map(value => value.trim()).includes('apikey'));
    const email = `installer-${randomUUID()}@example.test`;
    const password = `Test-${randomUUID()}-local`;
    await runtime.createAdmin({ email, password });
    await assert.rejects(runtime.createAdmin({ email, password }), /admin already exists/);
    const origin = await runtime.openApplication();
    const login = await fetch(`${origin}/login`); assert.equal(login.status, 200);
    const html = await login.text();
    assert.ok(html.includes('Local computer only'));
    assert.ok(html.includes(runtime.environment.NEXT_PUBLIC_SUPABASE_ANON_KEY));
    assert.equal(html.includes(runtime.environment.SUPABASE_SERVICE_ROLE_KEY), false);
    assert.equal(html.includes('desktop-runtime-public-key'), false);
    const jar = new Map();
    const auth = createServerClient(runtime.environment.SUPABASE_URL, runtime.environment.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
      cookies: { getAll: () => [...jar].map(([name, value]) => ({ name, value })), setAll: cookies => cookies.forEach(cookie => jar.set(cookie.name, cookie.value)) },
    });
    const signed = await auth.auth.signInWithPassword({ email, password });
    assert.equal(signed.error, null);
    const response = await fetch(`${origin}/dashboard`, { headers: { Cookie: [...jar].map(([name, value]) => `${name}=${value}`).join('; ') }, redirect: 'manual' });
    assert.equal(response.status, 200);
    database = postgres(runtime.environment.DATABASE_URL, { max: 1 });
    const [profile] = await database`select id from users where email = ${email}`;
    const [zone] = await database`insert into zones(name, abbreviation) values ('Installer smoke zone', 'SMK') returning id`;
    const memberId = randomUUID();
    await database`insert into users(id,first_name,full_name,role,zone_id) values (${memberId},'Smoke','Smoke Member','member',${zone.id})`;
    const [event] = await database`insert into events(name,category,date) values ('Installer smoke service','other',(now() at time zone 'Africa/Lagos')::date) returning id`;
    const { drizzle } = frontendRequire('drizzle-orm/postgres-js');
    const { recordAttendanceForProfile } = await import('../../frontend/app/lib/attendance-store.ts');
    const result = await recordAttendanceForProfile(drizzle(database), { id: profile.id, role: 'admin', zoneId: null }, event.id, { id: memberId, name: 'Smoke Member', status: 'Member' });
    assert.equal(result.ok, true);
    assert.equal((await recordAttendanceForProfile(drizzle(database), { id: profile.id, role: 'admin', zoneId: null }, event.id, { id: memberId, name: 'Smoke Member', status: 'Member' })).ok, false);
    const backup = await runtime.backup(); assert.ok(fs.statSync(backup).size > 100);
    await database.end(); database = null;
    await runtime.stop();
    assert.equal((await runtime.start()).needsAdmin, false);
    database = postgres(runtime.environment.DATABASE_URL, { max: 1 });
    const [persisted] = await database`select count(*)::int as count from attendance where user_id=${memberId}`;
    assert.equal(persisted.count, 1);
    console.log('PASS: local setup, admin login, dashboard, attendance, duplicate protection, backup, and restart persistence.');
  } catch (error) {
    const { redact } = require('../src/config.cjs');
    console.error(redact(await runtime.compose(['logs', '--no-color', '--tail', '50']).catch(() => ''), runtime.environment));
    throw error;
  } finally {
    if (database) await database.end();
    await runtime.stop();
    await runtime.compose(['down', '--volumes', '--remove-orphans']).catch(() => {});
    fs.rmSync(directory, { recursive: true, force: true });
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
