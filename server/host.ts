import { DatabaseSync } from 'node:sqlite';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createApp } from './app';
import { DemoProvider } from './ai';
import { Store } from './store';

const binary = './data/bin/cloudflared';
if (!existsSync(binary) && process.platform === 'linux' && process.arch === 'x64') {
  const response = await fetch(
    'https://github.com/cloudflare/cloudflared/releases/download/2026.12.0/cloudflared-linux-amd64',
  );
  const data = Buffer.from(await response.arrayBuffer());
  if (
    !response.ok ||
    createHash('sha256').update(data).digest('hex') !==
      '55a73f40dfac9bee4a3bde83d8e8ff9364ba35816c4921adca949dc4fb9ba3ef'
  )
    throw Error('Tunnel client download failed verification');
  mkdirSync('data/bin', { recursive: true });
  writeFileSync(binary, data, { mode: 0o755 });
}
let url = '';
// Snapshot once, while the original host may still have active players.
const source = existsSync('./data/realtime.sqlite')
  ? './data/realtime.sqlite'
  : './data/party.sqlite';
if (!existsSync('./data/atlas.sqlite') && existsSync(source)) {
  const original = new DatabaseSync(source, { readOnly: true });
  try {
    original.exec("VACUUM INTO './data/atlas.sqlite'");
  } finally {
    original.close();
  }
}
const store = new Store('./data/atlas.sqlite');
const app = createApp(store, new DemoProvider(), { coopOnly: true, publicUrl: () => url });
const local = 'http://127.0.0.1:3107';
const server = app.listen(3107, '127.0.0.1', () => {
  console.log('Host game at', local);
  const tunnel = spawn(
    existsSync(binary) ? binary : 'cloudflared',
    ['tunnel', '--no-autoupdate', '--protocol', 'http2', '--url', local],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  );
  tunnel.stderr.on('data', (data) => {
    const text = String(data);
    const address = text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
    if (address) {
      url = address[0];
      console.log('Guest entrance', url, '· Use Пригласить по ссылке inside your room.');
    }
    if (text.includes('ERR') || text.includes('Registered tunnel')) console.log(text.trim());
  });
  tunnel.on('error', (e) => console.error(e.message));
  tunnel.on('exit', () => {
    url = '';
    console.log('Tunnel closed. Restart npm run host to reconnect.');
  });
  const stop = () => {
    tunnel.kill();
    server.closeAllConnections();
    server.close(() => store.close());
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
});
