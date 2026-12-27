const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('churchDesktop', {
  start: () => ipcRenderer.invoke('desktop:start'),
  createAdmin: input => ipcRenderer.invoke('desktop:admin', input),
  open: () => ipcRenderer.invoke('desktop:open'),
  backup: () => ipcRenderer.invoke('desktop:backups'),
  logs: () => ipcRenderer.invoke('desktop:logs'),
  dockerHelp: () => ipcRenderer.invoke('desktop:docker-help'),
  onProgress: callback => {
    const listener = (_event, message) => callback(message);
    ipcRenderer.on('desktop:progress', listener);
    return () => ipcRenderer.removeListener('desktop:progress', listener);
  },
});
