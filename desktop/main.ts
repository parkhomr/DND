import { importAtlas } from './import';
import { app, BrowserWindow, protocol, ipcMain, session, net, dialog } from 'electron';
import { spawn, type ChildProcess } from 'node:child_process';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { createApp } from '../server/app';
import { DemoProvider } from '../server/ai';
import { Store } from '../server/store';
import { GAME_PROTOCOL } from '../src/lib/protocol';
import { releases } from './updates';

protocol.registerSchemesAsPrivileged([
  { scheme: 'veyr', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);
const origin = 'veyr://game';
const trusted = (s: string) => new URL(s).protocol === 'veyr:' && new URL(s).host === 'game';
if (!app.requestSingleInstanceLock()) app.quit();
else
  app
    .whenReady()
    .then(start)
    .catch((e) => {
      dialog.showErrorBox('Ошибка запуска', String(e));
      app.quit();
    });

async function start() {
  const profile = app.getPath('userData');
  const store = new Store(join(profile, 'campaigns.sqlite'));
  store.db.exec(
    'CREATE TABLE IF NOT EXISTS desktop_identity(endpoint TEXT PRIMARY KEY,sid TEXT NOT NULL)',
  );
  const root = app.isPackaged ? process.resourcesPath : app.getAppPath();
  const web = join(root, app.isPackaged ? 'game' : 'desktop-out-web');
  let publicUrl = '',
    remote = '',
    tunnel: ChildProcess | undefined;
  const server = createApp(store, new DemoProvider(), {
    coopOnly: true,
    publicUrl: () => publicUrl,
    webRoot: web,
    strictProtocol: true,
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw Error('Не удалось открыть сервер');
  const local = 'http://127.0.0.1:' + address.port;
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#111410',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      webviewTag: false,
    },
  });
  win.removeMenu();
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.on('will-attach-webview', (e) => e.preventDefault());
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) =>
    callback(permission === 'pointerLock' || permission === 'fullscreen'),
  );
  const updates = releases(
    (state) => {
      if (!win.isDestroyed()) win.webContents.send('release', state);
    },
    () => {
      store.db.prepare('VACUUM INTO ?').run(join(profile, 'backup-' + Date.now() + '.sqlite'));
    },
  );
  function host() {
    if (remote) return Promise.resolve(remote);
    if (publicUrl) return Promise.resolve(publicUrl);
    if (tunnel) throw Error('Подключение уже выполняется');
    updates.setHosting(true);
    const bin = join(
      root,
      app.isPackaged ? '' : 'build/bin',
      process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared',
    );
    return new Promise<string>((resolve, reject) => {
      const child = (tunnel = spawn(
        bin,
        ['tunnel', '--no-autoupdate', '--protocol', 'http2', '--url', local],
        { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] },
      ));
      let url = '',
        registered = false,
        issued = false;
      const timeout = setTimeout(() => {
        child.kill();
        reject(Error('Сервис приглашений недоступен. Повторите попытку.'));
      }, 35000);
      child.stderr!.on('data', (chunk) => {
        const msg = String(chunk);
        url = msg.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/)?.[0] ?? url;
        if (msg.includes('Registered tunnel connection')) registered = true;
        if (url && registered && child === tunnel && !issued) {
          issued = true;
          clearTimeout(timeout);
          // Give new Quick Tunnel DNS records time to propagate before sharing the URL.
          void delay(12000).then(() => {
            if (child === tunnel && !child.killed) {
              publicUrl = url;
              resolve(url);
            }
          });
        }
      });
      child.once('error', () => reject(Error('Не удалось запустить службу приглашений')));
      child.once('close', () => {
        clearTimeout(timeout);
        if (child === tunnel) {
          publicUrl = '';
          tunnel = undefined;
          updates.setHosting(false);
        }
        reject(Error('Соединение прервано'));
      });
    });
  }
  async function request(target: string, path: string, req?: Request) {
    const key = target === local ? 'local' : target;
    const row = store.db.prepare('SELECT sid FROM desktop_identity WHERE endpoint=?').get(key);
    const response = await fetch(target + path, {
      method: req?.method ?? 'GET',
      redirect: 'error',
      signal: req
        ? AbortSignal.any([req.signal, AbortSignal.timeout(18000)])
        : AbortSignal.timeout(12000),
      headers: {
        'content-type': 'application/json',
        'x-realms-protocol': GAME_PROTOCOL,
        ...(row ? { cookie: 'lr_session=' + row.sid } : {}),
      },
      body: req?.method === 'POST' ? await req.text() : undefined,
    });
    const sid = response.headers.get('set-cookie')?.match(/^lr_session=([a-f0-9-]{36});/)?.[1];
    if (sid) store.db.prepare('INSERT OR REPLACE INTO desktop_identity VALUES(?,?)').run(key, sid);
    return response;
  }
  protocol.handle('veyr', async (req) => {
    if (!trusted(req.url)) return new Response(null, { status: 403 });
    const { pathname, search } = new URL(req.url);
    if (pathname.startsWith('/api/')) {
      if (updates.state.phase === 'installing')
        return Response.json({ error: 'Установка обновления' }, { status: 503 });
      // A final long poll can arrive after the user has returned to the lobby.
      // Only create, join, reclaim or explicit resume starts a play session.
      const entering =
        !updates.playing &&
        (req.method === 'POST'
          ? ['/api/rooms', '/api/rooms/join', '/api/rooms/claim'].includes(pathname)
          : !search && /^\/api\/rooms\/[a-f0-9-]{36}$/.test(pathname));
      if (entering) updates.setPlaying(true);
      try {
        const response = await request(remote || local, pathname + search, req);
        if (
          entering &&
          (!response.ok || response.headers.get('x-realms-protocol') !== GAME_PROTOCOL)
        )
          updates.setPlaying(false);
        if (response.headers.get('x-realms-protocol') !== GAME_PROTOCOL)
          return Response.json(
            { error: 'Версии игры различаются. Обновите игру у всех участников.' },
            { status: 426 },
          );
        return new Response(await response.arrayBuffer(), {
          status: response.status,
          headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
        });
      } catch {
        if (entering) updates.setPlaying(false);
        return Response.json({ error: 'Нет связи с ведущим.' }, { status: 503 });
      }
    }
    if (pathname !== '/' && !/^\/(assets|art|fonts)\/[\w.-]+$|^\/sigil\.svg$/.test(pathname))
      return new Response(null, { status: 404 });
    const res = await net.fetch(
      pathToFileURL(join(web, pathname === '/' ? 'index.html' : pathname)).href,
    );
    const headers = new Headers(res.headers);
    headers.set(
      'Content-Security-Policy',
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'",
    );
    return new Response(res.body, { headers, status: res.status });
  });
  ipcMain.handle('realms', async (e, action: unknown, arg: unknown) => {
    if (
      e.sender !== win.webContents ||
      e.senderFrame !== win.webContents.mainFrame ||
      !trusted(e.senderFrame.url)
    )
      throw Error('Недоступно');
    if (action === 'status') return updates.state;
    if (updates.state.phase === 'installing') return '';
    switch (action) {
      case 'import': {
        if (remote || updates.state.blocked)
          throw Error('Сначала вернитесь в местное меню и завершите сервер');
        updates.setPlaying(true);
        try {
          const chosen = await dialog.showOpenDialog(win, {
            title: 'Выберите свою базу миров Вейра',
            filters: [{ name: 'SQLite', extensions: ['sqlite'] }],
            properties: ['openFile'],
          });
          if (chosen.canceled) return '';
          const localId = store.db
            .prepare("SELECT sid FROM desktop_identity WHERE endpoint='local'")
            .get()?.sid;
          if (!localId) throw Error('Нет локального профиля');
          return 'Добавлено миров: ' + importAtlas(store, chosen.filePaths[0], String(localId));
        } finally {
          updates.setPlaying(false);
        }
      }
      case 'check':
        updates.check();
        break;
      case 'later':
        updates.defer();
        break;
      case 'install':
        updates.install();
        break;

      case 'host':
        return host();
      case 'stop':
        tunnel?.kill();
        break;
      case 'home':
        remote = '';
        updates.setPlaying(false);
        break;
      case 'connect': {
        if (
          typeof arg !== 'string' ||
          !/^https:\/\/[a-z0-9-]+\.trycloudflare\.com\/#(join=[A-F0-9]{12}|claim=[a-f0-9-]{36})$/.test(
            arg,
          )
        )
          throw Error('Вставьте полную ссылку приглашения');
        const url = new URL(arg);
        let status: Response | undefined;
        for (const wait of [0, 2500, 5000]) {
          if (wait) await delay(wait);
          try {
            status = await request(url.origin, '/api/status');
            if (status.ok) break;
          } catch {}
        }
        if (!status)
          throw Error(
            'Нет связи с ведущим. Если сервер только что открыт, повторите через минуту.',
          );
        if (!status.ok || status.headers.get('x-realms-protocol') !== GAME_PROTOCOL)
          throw Error('Проверьте адрес и совместимость версий игры');
        remote = url.origin;
        return url.hash;
      }
      case 'fullscreen':
        win.setFullScreen(true);
        break;

      case 'windowed':
        win.setFullScreen(false);
        break;
      default:
        throw Error('Неизвестное действие');
    }
    return '';
  });
  app.on('second-instance', () => {
    win.restore();
    win.focus();
  });
  app.on('before-quit', () => {
    tunnel?.kill();
    server.close();
    server.closeAllConnections();
    store.close();
  });
  app.on('window-all-closed', () => app.quit());
  await win.loadURL(origin + '/');
  win.show();
  updates.check();
}
