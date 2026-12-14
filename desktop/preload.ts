import { contextBridge, ipcRenderer } from 'electron';
import type { DesktopBridge, UpdateState } from '../src/lib/protocol';
const bridge: DesktopBridge = {
  status: () => ipcRenderer.invoke('realms', 'status'),
  action: (action) => ipcRenderer.invoke('realms', action),
  connect: (url) => ipcRenderer.invoke('realms', 'connect', url),
  updates: (listener) => {
    const receive = (_: unknown, value: UpdateState) => listener(value);
    ipcRenderer.on('release', receive);
    return () => ipcRenderer.removeListener('release', receive);
  },
};
contextBridge.exposeInMainWorld('realms', bridge);
