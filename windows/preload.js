const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('bu2ra', {
  version: ipcRenderer.sendSync('get-version'),
  getSources: () => ipcRenderer.invoke('get-sources'),
  platform: process.platform,
  screenAccess: () => ipcRenderer.invoke('screen-access'),
  openScreenSettings: () => ipcRenderer.send('open-screen-settings'),
  quit: () => ipcRenderer.send('quit-app'),
  prepareRecording: o => ipcRenderer.invoke('prepare-recording', o),
  recordingStarted: t => ipcRenderer.send('recording-started', t),
  setPaused: p => ipcRenderer.send('rec-pause', p),
  saveRecording: o => ipcRenderer.invoke('save-recording', o),
  cancelRecording: () => ipcRenderer.invoke('cancel-recording'),
  listProjects: () => ipcRenderer.invoke('list-projects'),
  loadProject: d => ipcRenderer.invoke('load-project', d),
  saveSettings: o => ipcRenderer.invoke('save-settings', o),
  deleteProject: d => ipcRenderer.invoke('delete-project', d),
  openFolder: d => ipcRenderer.invoke('open-folder', d),
  exportVideo: o => ipcRenderer.invoke('export-video', o),
  reveal: f => ipcRenderer.invoke('reveal', f),
  toolbarCmd: c => ipcRenderer.send('toolbar-cmd', c),
  setProgress: p => ipcRenderer.send('set-progress', p),
  previewTarget: src => ipcRenderer.send('preview-target', src),
  setPendingSource: id => ipcRenderer.sendSync('set-pending-source', id),
  on: (ch, fn) => { const h = (_e, ...a) => fn(...a); ipcRenderer.on(ch, h); return () => ipcRenderer.removeListener(ch, h); }
});
