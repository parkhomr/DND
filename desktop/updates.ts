import { autoUpdater } from 'electron-updater';
import { app } from 'electron';
import type { UpdateState } from '../src/lib/protocol';

export function releases(send: (state: UpdateState) => void, backup: () => void) {
  const u = autoUpdater;
  u.autoDownload = true;
  u.autoInstallOnAppQuit = false;
  u.disableDifferentialDownload = false;
  u.allowDowngrade = false;
  u.allowPrerelease = false;
  let playing = false,
    timer: NodeJS.Timeout | undefined;
  let state: UpdateState = {
    phase: app.isPackaged ? 'idle' : 'development',
    version: app.getVersion(),
    blocked: false,
    hosting: false,
    deferred: false,
  };
  function change(patch: Partial<UpdateState>) {
    state = { ...state, ...patch };
    state.blocked = playing || state.hosting;
    clearTimeout(timer);
    if (state.phase === 'ready' && !state.blocked && !state.deferred)
      timer = setTimeout(install, 15000);
    send(state);
  }
  function fail(error: unknown) {
    console.error('Update failed', error);
    change({ phase: 'error' });
  }
  function install() {
    if (state.phase !== 'ready' || playing || state.hosting) return;
    change({ phase: 'installing' });
    try {
      backup();
      u.quitAndInstall(true, true);
    } catch (e) {
      fail(e);
    }
  }
  function check() {
    if (!['idle', 'current', 'error'].includes(state.phase)) return;
    change({ phase: 'checking', next: undefined, percent: 0, bytes: 0, total: 0 });
    void u
      .checkForUpdates()
      .then((result) => {
        if (!result) change({ phase: 'development' });
        return result?.downloadPromise;
      })
      .catch(fail);
  }
  u.on('error', fail);
  u.on('update-available', (info) => change({ phase: 'downloading', next: info.version }));
  u.on('download-progress', (info) =>
    change({
      phase: 'downloading',
      percent: Math.max(0, Math.min(100, info.percent)),
      bytes: info.transferred,
      total: Math.max(info.total, info.transferred),
    }),
  );
  u.on('update-not-available', () => change({ phase: 'current' }));
  u.on('update-downloaded', (info) => change({ phase: 'ready', next: info.version, percent: 100 }));
  return {
    get playing() {
      return playing;
    },
    get state() {
      return state;
    },
    check,
    install,
    defer() {
      if (state.phase === 'ready') change({ deferred: true });
    },
    setPlaying(value: boolean) {
      if (playing !== value) {
        playing = value;
        change({});
      }
    },
    setHosting(hosting: boolean) {
      change({ hosting });
    },
  };
}
