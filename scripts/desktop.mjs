import { build } from 'esbuild';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
const win = process.argv[2] === 'win' || (!process.argv[2] && process.platform === 'win32');
const file = win ? 'cloudflared.exe' : 'cloudflared';
const binary = 'build/bin/' + file;
const checksum = win
  ? 'd0e5ea55d46d0d28e5b55029f5a960b08751594634eb75e43652aeeb0082bcba'
  : '55a73f40dfac9bee4a3bde83d8e8ff9364ba35816c4921adca949dc4fb9ba3ef';
const local = [binary, 'data/bin/' + file].find(existsSync);
const data = local
  ? readFileSync(local)
  : Buffer.from(
      await (
        await fetch(
          'https://github.com/cloudflare/cloudflared/releases/download/2026.12.0/cloudflared-' +
            (win ? 'windows-amd64.exe' : 'linux-amd64'),
        )
      ).arrayBuffer(),
    );
if (createHash('sha256').update(data).digest('hex') !== checksum)
  throw Error('cloudflared checksum mismatch');
mkdirSync('build/bin', { recursive: true });
if (local !== binary) writeFileSync(binary, data, { mode: 0o755 });
await build({
  entryPoints: ['desktop/main.ts', 'desktop/preload.ts'],
  outdir: 'desktop-out',
  platform: 'node',
  format: 'cjs',
  outExtension: { '.js': '.cjs' },
  bundle: true,
  external: ['electron', 'electron-updater'],
  target: 'node22',
});
