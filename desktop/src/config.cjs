const { randomBytes, randomUUID, createHmac } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const PORTS = Object.freeze({ app: 3417, api: 55321, db: 55322 });
function localJwt(role, secret, issuedAt) {
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const body = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ iss: 'supabase', role, iat: issuedAt, exp: issuedAt + 315360000 })}`;
  return `${body}.${createHmac('sha256', secret).update(body).digest('base64url')}`;
}
function loadOrCreateConfig(directory) {
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  const file = path.join(directory, 'installation.json');
  if (!fs.existsSync(file)) {
    if (fs.readdirSync(directory).length) throw new Error('Installation settings are missing from an existing data folder. Restore installation.json from your backup; data has not been reset.');
    const config = { version: 1, installationId: randomUUID(), createdAt: Math.floor(Date.now() / 1000),
      dbPassword: randomBytes(32).toString('hex'), authDbPassword: randomBytes(32).toString('hex'), jwtSecret: randomBytes(32).toString('hex') };
    fs.writeFileSync(file, JSON.stringify(config, null, 2), { flag: 'wx', mode: 0o600 });
  }
  const config = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (config.version !== 1 || !/^[a-f0-9-]{36}$/.test(config.installationId) || !Number.isSafeInteger(config.createdAt) ||
    !['dbPassword', 'authDbPassword', 'jwtSecret'].every(key => /^[a-f0-9]{64}$/.test(config[key] ?? ''))) {
    throw new Error('Local installation settings are invalid. Restore the installation backup; do not reset the database.');
  }
  return config;
}
function installationEnvironment(config) {
  const anon = localJwt('anon', config.jwtSecret, config.createdAt);
  const service = localJwt('service_role', config.jwtSecret, config.createdAt);
  return {
    DATABASE_URL: `postgresql://postgres:${config.dbPassword}@127.0.0.1:${PORTS.db}/postgres`,
    SUPABASE_URL: `http://127.0.0.1:${PORTS.api}`,
    NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${PORTS.api}`,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: anon,
    DESKTOP_SUPABASE_URL: `http://127.0.0.1:${PORTS.api}`,
    DESKTOP_SUPABASE_ANON_KEY: anon,
    SUPABASE_SERVICE_ROLE_KEY: service,
    DESKTOP_MODE: '1',
    DESKTOP_SYNC_KEY: createHmac('sha256', config.jwtSecret).update('desktop-sync-worker-v1').digest('hex'),
    HOSTNAME: '127.0.0.1', PORT: String(PORTS.app), NODE_ENV: 'production',
    NEXT_TELEMETRY_DISABLED: '1',
    POSTGRES_PASSWORD: config.dbPassword, AUTH_DB_PASSWORD: config.authDbPassword, JWT_SECRET: config.jwtSecret,
  };
}
function redact(text, environment) {
  let value = String(text);
  for (const key of ['DESKTOP_SYNC_KEY', 'POSTGRES_PASSWORD', 'AUTH_DB_PASSWORD', 'JWT_SECRET', 'SUPABASE_SERVICE_ROLE_KEY', 'NEXT_PUBLIC_SUPABASE_ANON_KEY']) {
    if (environment[key]) value = value.split(environment[key]).join('[redacted]');
  }
  return value.replace(/postgres(?:ql)?:\/\/[^\s]+/g, '[database connection redacted]');
}
module.exports = { PORTS, loadOrCreateConfig, installationEnvironment, redact };
