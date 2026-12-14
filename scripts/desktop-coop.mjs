// Opt-in only. Opens a real temporary Quick Tunnel to an empty test profile.
import { _electron as electron, expect } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';
const root = mkdtempSync(join(tmpdir(), 'veyr-party-'));
const env = { ...process.env, XDG_CONFIG_HOME: root, XDG_CACHE_HOME: root };
delete env.ELECTRON_RUN_AS_NODE;
delete env.APPIMAGE;
const apps = [];
async function launch(name) {
  const instance = await electron.launch({
    executablePath: resolve('release/linux-unpacked/living-realms'),
    env,
    args: [
      '--ozone-platform=x11',
      '--enable-unsafe-swiftshader',
      '--user-data-dir=' + join(root, name),
    ],
  });
  apps.push(instance);
  instance.process().stderr.on('data', (data) => {
    if (/Error|failed/i.test(String(data))) console.log(String(data).slice(0, 380));
  });
  const page = await instance.firstWindow();
  await page.locator('.ow-lobby').waitFor();
  await page.getByLabel('Имя', { exact: true }).fill(name);
  return page;
}
try {
  const host = await launch('Ян'),
    guest = await launch('Дора');
  await host.getByText('Создать открытый мир').click();
  await host.locator('.realm-3d canvas').waitFor();
  const stats = await host.evaluate(async () => {
    const canvas = document.querySelector('.realm-3d canvas');
    const gl = canvas.getContext('webgl2');
    const clear = gl.clear;
    let frames = 0;
    gl.clear = function (mask) {
      if (mask & gl.COLOR_BUFFER_BIT) frames++;
      return clear.call(this, mask);
    };
    const start = performance.now();
    await new Promise((done) => setTimeout(done, 4000));
    gl.clear = clear;
    return {
      viewport: [innerWidth, innerHeight],
      buffer: [canvas.width, canvas.height],
      fps: (frames * 1000) / (performance.now() - start),
    };
  });
  console.log('Measured WebGL frames', stats);
  assert.ok(stats.fps > 0);
  await host.keyboard.press('Escape');
  await host.getByText('Полный экран', { exact: true }).click();
  await host.getByText('В окне', { exact: true }).click();
  const code = (await host.locator('.ow-header').innerText()).match(/[A-F0-9]{12}/)[0];
  const url = await host.evaluate(() => window.realms.action('host'));
  try {
    const test = await fetch(url + '/api/status');
    console.log('Public endpoint', test.status, test.headers.get('x-realms-protocol'));
  } catch (e) {
    console.log('Guest probe failed', e.cause?.code);
  }
  await guest.getByLabel('Ссылка ведущего').fill(url + '/#join=' + code);
  await expect(async () => {
    await guest.getByText('Открыть приглашение').click();
    await guest.waitForTimeout(1300);
    console.log('Notice', await guest.locator('.ow-error').allTextContents());
    await expect(guest.getByLabel('Код приглашения')).toHaveValue(code, { timeout: 3500 });
  }).toPass({ timeout: 120000 });
  await guest.getByRole('button', { name: 'Присоединиться', exact: true }).click();
  await expect(host.locator('.hero-tag')).toHaveCount(2, { timeout: 15000 });
  await expect(guest.locator('.hero-tag')).toHaveCount(2);
  await guest.keyboard.press('s');
  await expect(guest.locator('.realm-3d')).toHaveAttribute('aria-label', /Дора: 12, 25/);
  await host.getByLabel('Выйти в меню').click();
  await host.locator('.ow-lobby').waitFor();
  const state = await host.evaluate(() => window.realms.status());
  assert.ok(state.blocked && state.hosting);
  await guest.keyboard.press('d');
  await expect(guest.locator('.realm-3d')).toHaveAttribute('aria-label', /Дора: 13, 25/);
  await guest.keyboard.press('Escape');
  await guest.getByLabel('Выйти в меню').click();
  await host.evaluate(() => window.realms.action('stop'));
  await expect
    .poll(() => host.evaluate(async () => (await window.realms.status()).blocked), {
      timeout: 15000,
    })
    .toBe(false);
  console.log(
    'Two packaged clients joined through the public relay, moved and held the host update lock until server shutdown.',
  );
} finally {
  for (const instance of apps.reverse()) await instance.close().catch(() => {});
  rmSync(root, { recursive: true, force: true, maxRetries: 5 });
}
