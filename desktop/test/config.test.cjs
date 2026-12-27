const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { loadOrCreateConfig, installationEnvironment, redact, PORTS } = require('../src/config.cjs');

test('independent installations have different credentials and preserve them across restarts', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'church-desktop-test-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const first = loadOrCreateConfig(path.join(root, 'one'));
  const second = loadOrCreateConfig(path.join(root, 'two'));
  assert.deepEqual(loadOrCreateConfig(path.join(root, 'one')), first);
  assert.notEqual(first.installationId, second.installationId);
  assert.notEqual(first.jwtSecret, second.jwtSecret);
  assert.notEqual(first.dbPassword, second.dbPassword);
  assert.equal(PORTS.api, 55321);
});
test('corrupted configuration fails without rotating credentials or resetting data', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'church-desktop-test-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.writeFileSync(path.join(root, 'installation.json'), '{"version":99}');
  assert.throws(() => loadOrCreateConfig(root), /invalid/);
  assert.equal(fs.readFileSync(path.join(root, 'installation.json'), 'utf8'), '{"version":99}');
});
test('environment targets loopback only and launcher errors redact local credentials', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'church-desktop-test-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const environment = installationEnvironment(loadOrCreateConfig(root));
  assert.equal(new URL(environment.DATABASE_URL).hostname, '127.0.0.1');
  assert.equal(environment.HOSTNAME, '127.0.0.1');
  assert.equal(environment.DESKTOP_MODE, '1');
  assert.equal(environment.SUPABASE_URL, environment.DESKTOP_SUPABASE_URL);
  const log = redact(Object.values(environment).join('\n'), environment);
  for (const key of ['JWT_SECRET', 'POSTGRES_PASSWORD', 'AUTH_DB_PASSWORD', 'SUPABASE_SERVICE_ROLE_KEY']) assert.equal(log.includes(environment[key]), false);
});
test('missing credentials in an existing data folder never silently create an empty installation', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'church-desktop-test-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'backups'));
  assert.throws(() => loadOrCreateConfig(root), /settings are missing/);
  assert.equal(fs.existsSync(path.join(root, 'installation.json')), false);
});
