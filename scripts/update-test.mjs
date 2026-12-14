// Exercise production updater binaries in an isolated profile against a temporary HTTP range feed.
import { chromium, expect } from '@playwright/test';
import express from 'express';
import {
  readlinkSync,
  mkdtempSync,
  writeFileSync,
  readFileSync,
  copyFileSync,
  cpSync,
  rmSync,
  readdirSync,
  statSync,
  mkdirSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import assert from 'node:assert/strict';
const win = process.platform === 'win32',
  out = resolve('release'),
  next = join(out, 'upgrade');
const v = JSON.parse(readFileSync('package.json')).version;
const newer = v.replace(/\d+$/, (s) => String(Number(s) + 1));
const suffix = win ? '.exe' : '.AppImage';
function build(upgrade) {
  const args = [
    '--config',
    'electron-builder.cjs',
    win ? '--win' : '--linux',
    win ? 'nsis' : 'AppImage',
    '--x64',
    '--publish',
    'never',
  ];
  if (upgrade)
    args.push('-c.extraMetadata.version=' + newer, '-c.directories.output=release/upgrade');
  execFileSync(process.execPath, ['node_modules/electron-builder/cli.js', ...args], {
    stdio: 'inherit',
  });
}
if (win && (!process.argv.includes('--windows-ci') || process.env.GITHUB_ACTIONS !== 'true'))
  throw Error('Use an ephemeral Windows Actions runner for the NSIS installation test');
if (win) build(true);
else if (!process.argv.includes('--prepared')) {
  execFileSync('npm', ['run', 'desktop:web'], { stdio: 'inherit' });
  execFileSync(process.execPath, ['scripts/desktop.mjs', 'linux'], { stdio: 'inherit' });
  build(false);
  build(true);
}
const tmp = mkdtempSync(join(tmpdir(), 'realms-update-'));
const env = {
  ...process.env,
  XDG_CONFIG_HOME: tmp,
  XDG_CACHE_HOME: tmp,
  APPDATA: tmp,
  LOCALAPPDATA: tmp,
};
delete env.ELECTRON_RUN_AS_NODE;
const artifact = (dir, version) =>
  !win
    ? join(dir, 'Living-Realms-linux-x86_64.AppImage')
    : join(
        dir,
        readdirSync(dir).find((n) => n.includes('-' + version + '-') && n.endsWith(suffix)),
      );
const target = artifact(next, newer);
const installed = join(tmp, 'Realms' + suffix);
copyFileSync(artifact(out, v), installed);
if (!win) env.APPIMAGE = installed;
let transferred = 0,
  ranges = 0,
  release;
const gate = new Promise((r) => (release = r));
const feed = express();
feed.use(async (req, res, go) => {
  if (req.path.endsWith('.yml')) await gate;
  if (req.path.endsWith(suffix)) {
    if (req.headers.range) ranges++;
    res.on('finish', () => {
      transferred += Number(res.getHeader('content-length'));
    });
  }
  go();
});
feed.use(express.static(next));
feed.use(express.static(out));
const http = feed.listen(0, '127.0.0.1');
await once(http, 'listening');
const folder = win ? 'win-unpacked' : 'linux-unpacked';
const profile = join(tmp, win ? 'profile' : 'living-realms');
const base = join(tmp, 'app');
if (win) execFileSync(installed, ['/S', '/D=' + base], { stdio: 'inherit' });
else cpSync(join(out, folder), base, { recursive: true });
const feedFile = join(base, 'resources', 'app-update.yml');
writeFileSync(
  feedFile,
  'provider: generic\nurl: http://127.0.0.1:' +
    http.address().port +
    '/\nuseMultipleRangeRequest: false\nupdaterCacheDirName: realms-test-cache\n',
);
const exe = win ? 'Living Realms.exe' : 'living-realms';
let instance;
async function launch(root) {
  // Attach only to Chromium. A main-process debugger holds the app open on quitAndInstall.
  const active = join(profile, 'DevToolsActivePort');
  rmSync(active, { force: true });
  instance = spawn(
    join(root, exe),
    [
      '--remote-debugging-port=0',
      '--user-data-dir=' + profile,
      '--enable-unsafe-swiftshader',
      ...(win ? [] : ['--ozone-platform=x11']),
    ],
    { env, stdio: ['ignore', 'ignore', 'pipe'] },
  );
  instance.stderr.on('data', (buf) => {
    if (/failed|download|update/i.test(String(buf))) console.log(String(buf).slice(0, 350));
  });
  await expect
    .poll(
      () => {
        try {
          return Number(readFileSync(active, 'utf8').split('\n')[0]);
        } catch {
          return 0;
        }
      },
      { timeout: 20000 },
    )
    .toBeGreaterThan(0);
  const port = Number(readFileSync(active, 'utf8').split('\n')[0]);
  const browser = await chromium.connectOverCDP('http://127.0.0.1:' + port);
  const ctx = browser.contexts()[0];
  const page = ctx.pages()[0] ?? (await ctx.waitForEvent('page', { timeout: 15000 }));
  page.on('pageerror', (e) => console.log(e));
  page.setDefaultTimeout(15000);
  await page.locator('.ow-lobby').waitFor();
  return page;
}
async function campaign(page) {
  return page.evaluate(async () => {
    const read = async (path) => (await fetch('/api/rooms' + path)).json();
    const [{ id }] = await read('');
    return { room: await read('/' + id), journal: await read('/' + id + '/history') };
  });
}
try {
  const page = await launch(base);

  assert.equal(await page.evaluate(() => typeof window.require), 'undefined');

  await page.getByLabel('Имя', { exact: true }).fill('Лада');
  await page.getByText('Создать открытый мир').click();
  await page.locator('.realm-3d canvas').waitFor();
  await page.locator('.desktop-nav').getByText(/Меню/).click();
  await page.locator('.graphics summary').click();
  await page.getByLabel('Качество').selectOption('Среднее');
  await page.locator('.graphics button').click();
  await page.locator('.realm-3d canvas').waitFor();
  await page.keyboard.press('d');
  await expect(page.locator('.realm-3d')).toHaveAttribute('aria-label', /Лада: 13, 24/);
  await page.keyboard.press('j');
  await page.locator('.ow-sidebar.open').waitFor();
  await page.keyboard.press('Escape');
  await page.screenshot({ path: join(out, 'desktop.png') });
  await page.locator('.guide-card').click();
  await page.getByRole('button', { name: /Идти сюда/ }).click();
  await expect(page.locator('.realm-3d')).toHaveAttribute('aria-label', /Лада: 17, 21/, {
    timeout: 20000,
  });
  await page.keyboard.press('e');
  await page.getByRole('button', { name: /Узнать о Колоколе/ }).click();
  await expect.poll(async () => (await campaign(page)).room.flags).toContain('main:started');
  const saved = await campaign(page);
  assert.ok(saved.journal.length > 0);
  console.log('Playing variant', await page.evaluate(() => window.realms.status()));
  await page.evaluate(() => {
    window.received = [];
    window.realms.updates((s) => window.received.push(s.phase));
  });
  release();
  await expect
    .poll(() => page.evaluate(async () => (await window.realms.status()).phase), { timeout: 90000 })
    .toBe('ready');
  const state = await page.evaluate(() => window.realms.status());
  console.log('Downloaded', state, { ranges, transferred, full: statSync(target).size });
  assert.equal(state.phase, 'ready');
  assert.equal(state.next, newer);
  assert.ok(state.blocked);
  assert.ok(await page.evaluate(() => window.received.includes('downloading')));
  if (!win) assert.ok(ranges > 0 && transferred > 0 && transferred < statSync(target).size);
  await page.evaluate(() => window.realms.action('install'));
  await page.waitForTimeout(16000);
  assert.equal((await page.evaluate(() => window.realms.status())).phase, 'ready');
  await page.keyboard.press('Escape');
  if (!(await page.locator('.ow-header').isVisible()))
    await page.locator('.desktop-nav').getByText(/Меню/).click();
  await page.locator('[aria-label="Выйти в меню"]').click();
  await page.locator('.ow-lobby').waitFor();
  await expect(page.locator('.release-widget section')).toBeVisible();
  assert.equal((await page.evaluate(() => window.realms.status())).blocked, false);
  await page.screenshot({ path: join(out, 'desktop-update.png') });
  const original = instance.pid;
  await expect
    .poll(() => readdirSync(profile).some((name) => name.startsWith('backup-')), { timeout: 35000 })
    .toBe(true);
  await expect.poll(() => instance.exitCode, { timeout: 30000 }).toBe(0);
  const hash = (path) => createHash('sha512').update(readFileSync(path)).digest('hex');
  let extracted;
  if (win) {
    const expected = hash(join(next, folder, 'resources', 'app.asar'));
    await expect
      .poll(
        () => {
          try {
            return hash(join(base, 'resources', 'app.asar'));
          } catch {
            return '';
          }
        },
        { timeout: 120000 },
      )
      .toBe(expected);
    extracted = base;
    // NSIS can auto-start the new version in the runner's default profile.
    await new Promise((resolve) => setTimeout(resolve, 8000));
    execFileSync('powershell', [
      '-NoProfile',
      '-Command',
      `Get-Process 'Living Realms' -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq '${join(base, exe)}' } | Stop-Process -Force; exit 0`,
    ]);
  } else {
    assert.equal(hash(installed), hash(target));
    // A FUSE-enabled machine also launches the installed image. Stop only the new
    // process whose private test profile and exact AppImage path we can prove.
    if (process.platform === 'linux') {
      for (let i = 0; i < 60; i++) {
        let pid;
        try {
          pid = Number(readlinkSync(join(profile, 'SingletonLock')).split('-').pop());
        } catch {}
        if (pid > 1 && pid !== original) {
          const binary = readlinkSync('/proc/' + pid + '/exe');
          assert.match(binary, /\/\.mount_Realms[^/]+\/living-realms$/);
          assert.equal(
            hash(join(binary, '..', 'resources', 'app.asar')),
            hash(join(next, folder, 'resources', 'app.asar')),
          );
          console.log('Auto-relaunch detected in test profile');
          await new Promise((r) => setTimeout(r, 2000));
          process.kill(pid, 'SIGTERM');
          await new Promise((r) => setTimeout(r, 1500));
          break;
        }
        await new Promise((r) => setTimeout(r, 200));
      }
    }
    const unpack = join(tmp, 'verified');
    mkdirSync(unpack);
    execFileSync(installed, ['--appimage-extract'], { cwd: unpack, stdio: 'ignore' });
    extracted = join(unpack, 'squashfs-root');
    copyFileSync(feedFile, join(extracted, 'resources', 'app-update.yml'));
  }
  instance = undefined;
  const reopened = await launch(extracted);
  assert.equal((await reopened.evaluate(() => window.realms.status())).version, newer);
  assert.equal(
    await reopened.evaluate(() => JSON.parse(localStorage.getItem('veyr.graphics')).name),
    'Среднее',
  );
  await reopened.getByText(/Мир · Лада/).click();
  await expect(reopened.locator('.realm-3d')).toHaveAttribute('aria-label', /Лада: 17, 21/);
  assert.deepEqual(await campaign(reopened), saved);
  console.log('Full room state, inventory, quest flags and journal verified');
  console.log('Installed image, settings and saved hero verified');
} finally {
  release();
  if (instance && instance.exitCode === null) {
    instance.kill();
    await once(instance, 'exit').catch(() => {});
  }
  http.closeAllConnections();
  http.close();
  rmSync(tmp, { recursive: true, force: true, maxRetries: 3 });
}
