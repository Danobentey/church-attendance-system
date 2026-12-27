const { app, BrowserWindow, ipcMain, Menu, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { LocalRuntime } = require('./local-runtime.cjs');

let setupWindow, workspaceWindow, runtime, quitting = false;
const setupFile = path.join(__dirname, '..', 'ui', 'index.html');
const setupUrl = pathToFileURL(setupFile).href;
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { const window = workspaceWindow ?? setupWindow; if (window?.isMinimized()) window.restore(); window?.focus(); });
  app.whenReady().then(() => {
    const dataDirectory = path.join(process.env.LOCALAPPDATA || app.getPath('appData'), 'COCIkejaAttendance');
    runtime = new LocalRuntime({ dataDirectory,
      resourcesDirectory: app.isPackaged ? path.join(process.resourcesPath, 'local') : path.join(__dirname, '..', fs.existsSync(path.join(__dirname, '..', 'staging-next', 'ready.json')) ? 'staging-next' : 'staging'),
      progress: message => setupWindow?.webContents.send('desktop:progress', message) });
    registerHandlers();
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      { label: 'Application', submenu: [{ label: 'Local setup and backups', click: showSetup }, { type: 'separator' }, { role: 'quit' }] },
      { role: 'editMenu' }, { role: 'viewMenu' },
    ]));
    showSetup();
  }).catch(error => { require('electron').dialog.showErrorBox('Local setup failed', error.message); app.quit(); });
  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', event => {
    if (quitting || !runtime) return;
    event.preventDefault(); quitting = true;
    runtime.stop().finally(() => app.exit(0));
  });
}
function secureWindow(options) {
  const window = new BrowserWindow({ width: 1150, height: 850, minWidth: 700, minHeight: 600,
    backgroundColor: '#f7f7f8', ...options,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true, ...options.webPreferences } });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  return window;
}
function showSetup() {
  if (setupWindow) { setupWindow.show(); setupWindow.focus(); return; }
  setupWindow = secureWindow({ title: 'COC Ikeja — Local setup', webPreferences: { preload: path.join(__dirname, 'preload.cjs') } });
  setupWindow.webContents.on('will-navigate', (event, url) => { if (url !== setupUrl) event.preventDefault(); });
  setupWindow.on('closed', () => { setupWindow = null; });
  setupWindow.loadFile(setupFile);
}
function trusted(event) {
  if (!setupWindow || event.sender !== setupWindow.webContents || event.senderFrame !== event.sender.mainFrame || event.senderFrame.url !== setupUrl) throw new Error('Unsupported setup request.');
}
function handle(name, action) {
  ipcMain.handle(name, async (event, input) => {
    trusted(event);
    try { return { ok: true, result: await action(input) }; }
    catch (error) { runtime.log(error.message); return { ok: false, error: error.message }; }
  });
}
function registerHandlers() {
  handle('desktop:start', () => runtime.start());
  handle('desktop:admin', input => runtime.createAdmin(input));
  handle('desktop:docker-help', () => shell.openExternal('https://docs.docker.com/desktop/setup/install/windows-install/'));
  handle('desktop:backups', async () => { const file = await runtime.backup(); await shell.openPath(path.dirname(file)); return file; });
  handle('desktop:logs', () => shell.openPath(runtime.directory));
  handle('desktop:open', async () => {
    const origin = await runtime.openApplication();
    if (workspaceWindow) { workspaceWindow.show(); workspaceWindow.focus(); }
    else {
      // Application pages never receive the privileged setup preload bridge.
      workspaceWindow = secureWindow({ title: 'COC Ikeja Attendance — Local computer' });
      workspaceWindow.webContents.on('will-navigate', (event, url) => {
        try { if (new URL(url).origin !== origin) event.preventDefault(); } catch { event.preventDefault(); }
      });
      workspaceWindow.on('closed', () => { workspaceWindow = null; });
      await workspaceWindow.loadURL(`${origin}/login`);
    }
    setupWindow?.close();
  });
}
