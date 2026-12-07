const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  isDesktop: true,
  signInWithGoogle: (supabaseUrl) => ipcRenderer.invoke('google-oauth', supabaseUrl),
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  cloudFetch: (url, options) => ipcRenderer.invoke('cloud-fetch', { url, options }),
  cloudOAuth: (authUrl) => ipcRenderer.invoke('cloud-oauth', authUrl)
});
