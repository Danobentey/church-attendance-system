const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { build } = require('esbuild');
const root = path.resolve(__dirname, '..', '..');
const desktop = path.join(root, 'desktop');
const staging = path.join(desktop, process.argv.includes('--preview') ? 'staging-next' : 'staging');
const frontend = path.join(root, 'frontend');
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

function includeFile(source) {
  const name = path.basename(source);
  return name !== '.env' && !name.startsWith('.env.') && !['.git', '.agents', 'CREDENTIALS.md'].includes(name);
}
async function prepare() {
  if (process.argv.includes('--windows') && process.platform !== 'win32') throw new Error('Build the Windows installer on Windows so Node and native Next.js modules match the target. Use the Windows packaging workflow.');
  for (const directory of ['backend', 'frontend']) {
    if (!fs.existsSync(path.join(root, directory, 'node_modules'))) throw new Error(`Run npm ci in ${directory} before packaging.`);
  }
  fs.rmSync(staging, { recursive: true, force: true }); fs.mkdirSync(staging, { recursive: true });
  // Explicit dummy build values take precedence over developer .env.local values.
  const environment = { ...process.env, DESKTOP_BUILD: '1', NEXT_TELEMETRY_DISABLED: '1',
    DATABASE_URL: 'postgresql://build:build@127.0.0.1:55322/build',
    NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:55321', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'desktop-runtime-public-key',
    DESKTOP_SUPABASE_URL: 'http://127.0.0.1:55321', DESKTOP_SUPABASE_ANON_KEY: 'desktop-runtime-public-key',
    SUPABASE_SERVICE_ROLE_KEY: 'desktop-runtime-service-key' };
  execFileSync(npm, ['run', 'build'], { cwd: frontend, env: environment, stdio: 'inherit', shell: process.platform === 'win32' });
  const standalone = path.join(frontend, '.next', 'standalone');
  fs.cpSync(standalone, path.join(staging, 'app'), { recursive: true, dereference: true, filter: includeFile });
  let entryDirectory = path.join(staging, 'app');
  if (!fs.existsSync(path.join(entryDirectory, 'server.js'))) {
    entryDirectory = path.join(entryDirectory, 'frontend');
    if (!fs.existsSync(path.join(entryDirectory, 'server.js'))) throw new Error('Next.js standalone server.js was not generated.');
    fs.writeFileSync(path.join(staging, 'app', 'server.js'), "require('./frontend/server.js');\n");
  }
  fs.cpSync(path.join(frontend, 'public'), path.join(entryDirectory, 'public'), { recursive: true });
  fs.cpSync(path.join(frontend, '.next', 'static'), path.join(entryDirectory, '.next', 'static'), { recursive: true });
  fs.mkdirSync(path.join(staging, 'node'));
  fs.copyFileSync(process.execPath, path.join(staging, 'node', process.platform === 'win32' ? 'node.exe' : 'node'));
  if (process.platform !== 'win32') fs.chmodSync(path.join(staging, 'node', 'node'), 0o755);
  fs.cpSync(path.join(desktop, 'database'), path.join(staging, 'database'), { recursive: true });
  fs.mkdirSync(path.join(staging, 'migrations', 'meta'), { recursive: true });
  for (const file of fs.readdirSync(path.join(root, 'backend', 'drizzle')).filter(file => /^\d{4}_.+\.sql$/.test(file))) {
    fs.copyFileSync(path.join(root, 'backend', 'drizzle', file), path.join(staging, 'migrations', file));
  }
  fs.copyFileSync(path.join(root, 'backend', 'drizzle', 'meta', '_journal.json'), path.join(staging, 'migrations', 'meta', '_journal.json'));
  await build({ entryPoints: [path.join(__dirname, 'database-helper.ts')], outfile: path.join(staging, 'database-helper.cjs'), bundle: true, platform: 'node', target: 'node22', format: 'cjs', logLevel: 'info' });
  audit(staging);
  fs.writeFileSync(path.join(staging, 'ready.json'), JSON.stringify({ version: require('../package.json').version, preparedAt: new Date().toISOString() }));
  console.log('Desktop resources prepared. No project .env files or membership CSVs are included.');
}
function audit(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (!includeFile(full) || /members-import.*\.csv$/i.test(entry.name)) throw new Error(`Private/unexpected file in package: ${entry.name}`);
    if (entry.isDirectory()) audit(full);
  }
}
if (require.main === module) prepare().catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = { includeFile, audit };
