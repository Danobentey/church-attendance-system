const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');
const { PORTS, loadOrCreateConfig, installationEnvironment, redact } = require('./config.cjs');

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
class LocalRuntime {
  constructor({ dataDirectory, resourcesDirectory, progress = () => {} }) {
    this.directory = dataDirectory; this.resources = resourcesDirectory; this.progress = progress;
    this.config = loadOrCreateConfig(dataDirectory); this.environment = installationEnvironment(this.config);
    this.project = `coc-ikeja-${this.config.installationId}`;
    this.stack = path.join(this.directory, 'stack'); this.server = null; this.prepared = false;
    this.node = path.join(this.resources, 'node', process.platform === 'win32' ? 'node.exe' : 'node');
    this.logFile = path.join(this.directory, 'launcher.log');
  }
  log(value) { fs.appendFileSync(this.logFile, `${new Date().toISOString()} ${redact(value, this.environment)}\n`, { mode: 0o600 }); }
  run(command, args, { input, timeout = 120000, outputFile } = {}) {
    return new Promise((resolve, reject) => {
      const child = spawn(command, args, { env: { ...process.env, ...this.environment }, cwd: this.directory, windowsHide: true, shell: false, stdio: ['pipe', 'pipe', 'pipe'] });
      let output = '', errors = ''; let settled = false;
      const stream = outputFile ? fs.createWriteStream(outputFile, { flags: 'wx', mode: 0o600 }) : null;
      const timer = setTimeout(() => { child.kill(); finish(new Error('The operation timed out. Check Docker Desktop and try again.')); }, timeout);
      const finish = (error, result) => { if (settled) return; settled = true; clearTimeout(timer); if (error) { stream?.destroy(); reject(error); } else if (stream) stream.end(() => resolve(result)); else resolve(result); };
      child.stdout.on('data', chunk => { if (stream) stream.write(chunk); else if (output.length < 200000) output += chunk; });
      child.stderr.on('data', chunk => { if (errors.length < 50000) errors += chunk; });
      stream?.on('error', error => { child.kill(); finish(error); });
      child.on('error', error => finish(new Error(error.code === 'ENOENT' ? `${path.basename(command)} is missing. Install Docker Desktop with Linux containers, then retry.` : redact(error.message, this.environment))));
      child.on('close', code => {
        if (code !== 0) { this.log(errors); finish(new Error(redact(errors.trim() || `Local command failed (${code}).`, this.environment))); }
        else finish(null, output.trim());
      });
      child.stdin.end(input ?? '');
      child.stdin.on('error', () => {});
    });
  }
  compose(args, options) {
    return this.run('docker', ['compose', '--project-name', this.project, '--project-directory', this.stack,
      '--file', path.join(this.stack, 'compose.yaml'), ...args], options);
  }
  helper(operation, input) {
    return this.run(this.node, [path.join(this.resources, 'database-helper.cjs'), operation, path.join(this.resources, 'migrations')], { input: input ? JSON.stringify(input) : undefined });
  }
  async start() {
    if (this.starting) return this.starting;
    this.starting = this.prepare().catch(error => { this.prepared = false; throw error; }).finally(() => { this.starting = null; });
    return this.starting;
  }
  async prepare() {
    this.progress('Checking Docker Desktop…');
    const type = await this.run('docker', ['info', '--format', '{{.OSType}}'], { timeout: 20000 });
    if (type !== 'linux') throw new Error('Switch Docker Desktop to Linux containers, then retry.');
    await this.run('docker', ['compose', 'version'], { timeout: 20000 });
    fs.mkdirSync(this.stack, { recursive: true, mode: 0o700 });
    fs.cpSync(path.join(this.resources, 'database'), this.stack, { recursive: true });
    // Compose substitutes environment values from the child environment, not a shared/cloud .env file.
    this.progress('Starting the local database and login service. First setup downloads Docker images and needs internet…');
    await this.compose(['up', '-d', '--wait', '--wait-timeout', '240'], { timeout: 900000 });
    await this.waitFor(`http://127.0.0.1:${PORTS.api}/auth/v1/health`, 90000);
    const status = JSON.parse(await this.helper('status'));
    if (status.installedMigrations > status.expectedMigrations) throw new Error('This database needs a newer version of the app. Install the newer version; data has not been reset.');
    if (status.initialized && status.installedMigrations < status.expectedMigrations) {
      this.progress('Backing up local data before the database upgrade…'); await this.backup();
    }
    this.progress('Preparing application tables and service schedules…');
    await this.helper('migrate');
    this.prepared = true;
    return JSON.parse(await this.helper('status'));
  }
  async createAdmin(input) {
    if (!this.prepared) throw new Error('Start local services first.');
    return JSON.parse(await this.helper('admin', input));
  }
  async openApplication() {
    if (!this.prepared) throw new Error('Start local services first.');
    const status = JSON.parse(await this.helper('status'));
    if (status.needsAdmin) throw new Error('Create the first local admin account first.');
    if (!this.server) {
      await new Promise((resolve, reject) => {
        const probe = net.createServer(); probe.once('error', () => reject(new Error(`Port ${PORTS.app} is already in use. Close the other application and retry.`)));
        probe.listen(PORTS.app, '127.0.0.1', () => probe.close(resolve));
      });
      this.progress('Opening your local attendance workspace…');
      const child = spawn(this.node, [path.join(this.resources, 'app', 'server.js')], { cwd: path.join(this.resources, 'app'), env: { ...process.env, ...this.environment }, windowsHide: true, shell: false, stdio: ['ignore', 'pipe', 'pipe'] });
      this.server = child;
      child.stdout.on('data', value => this.log(value)); child.stderr.on('data', value => this.log(value));
      child.on('error', error => this.log(error.message));
      child.on('exit', () => { if (this.server === child) this.server = null; });
    }
    await this.waitFor(`http://127.0.0.1:${PORTS.app}/login`, 60000);
    if (!this.syncTimer) {
      const tick = () => {
        if (this.syncInProgress) return;
        this.syncInProgress = true;
        fetch(`http://127.0.0.1:${PORTS.app}/api/sync/local`, {
          method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.environment.DESKTOP_SYNC_KEY}` },
          body: JSON.stringify({ action: 'run' }), signal: AbortSignal.timeout(280000),
        }).catch(() => {}).finally(() => { this.syncInProgress = false; });
      };
      this.syncTimer = setInterval(tick, 60000); this.syncTimer.unref(); tick();
    }
    return `http://127.0.0.1:${PORTS.app}`;
  }
  async waitFor(url, timeout) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      try { const response = await fetch(url, { signal: AbortSignal.timeout(3000) }); if (response.ok) return; } catch { /* service is still starting */ }
      await pause(500);
    }
    throw new Error('The local service did not become ready. Check Docker Desktop, then retry.');
  }
  async backup() {
    const directory = path.join(this.directory, 'backups'); fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
    const file = path.join(directory, `church-${new Date().toISOString().replace(/[:.]/g, '-')}.sql`);
    try { await this.compose(['exec', '-T', 'db', 'pg_dump', '-U', 'postgres', '-d', 'postgres', '--no-owner', '--no-privileges'], { outputFile: file }); }
    catch (error) { fs.rmSync(file, { force: true }); throw error; }
    return file;
  }
  async stop() {
    clearInterval(this.syncTimer); this.syncTimer = null;
    if (this.server) {
      const child = this.server; this.server = null;
      child.kill();
      if (process.platform === 'win32' && child.pid) await this.run('taskkill', ['/PID', String(child.pid), '/T', '/F'], { timeout: 10000 }).catch(() => {});
    }
    // Stop only this installation's containers. Never delete volumes or stop Docker itself.
    if (fs.existsSync(path.join(this.stack, 'compose.yaml'))) await this.compose(['stop', '--timeout', '5'], { timeout: 20000 }).catch(error => this.log(error.message));
  }
}
module.exports = { LocalRuntime };
