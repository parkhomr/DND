import { test as base, expect, type Page } from '@playwright/test';
import { createApp } from '../server/app';
import { Store } from '../server/store';
import { DemoProvider } from '../server/ai';
import type { PublicCampaign, Command } from '../src/lib/types';
const high = (_min: number, max: number) => max;
const test = base.extend<{ realm: { page: Page; origin: string; store: Store } }>({
  realm: async ({ browser }, use) => {
    const store = new Store(':memory:');
    const server = createApp(store, new DemoProvider(), { rng: high }).listen(0, '127.0.0.1');
    await new Promise<void>((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const address = server.address() as { port: number };
    const origin = `http://127.0.0.1:${address.port}`;
    const context = await browser.newContext({ viewport: { width: 1440, height: 950 } });
    const page = await context.newPage();
    try {
      await use({ page, origin, store });
    } finally {
      await context.close();
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve())),
      );
      store.close();
    }
  },
});
async function create(page: Page, origin: string) {
  await page.goto(origin);
  await page.getByRole('button', { name: 'Начать свою историю' }).click();
  await page.getByRole('button', { name: 'Продолжить', exact: true }).click();
  await page.getByRole('button', { name: 'Продолжить', exact: true }).click();
  await page.getByLabel('ИМЯ ПЕРСОНАЖА').fill('Ветла');
  await page.getByRole('button', { name: 'Войти в Вейр' }).click();
  await expect(
    page.getByRole('heading', { name: '«Последний уголёк»', exact: true }),
  ).toBeVisible();
  await expect(page.locator('.opening-transition')).toHaveCount(0);
}
async function state(page: Page, origin: string) {
  const id = await page.evaluate(() => localStorage.getItem('lr_active'));
  const r = await page.request.get(`${origin}/api/campaigns/${id}`);
  expect(r.ok()).toBeTruthy();
  return (await r.json()) as PublicCampaign;
}
async function command(page: Page, origin: string, cmd: Command) {
  const c = await state(page, origin);
  const r = await page.request.post(`${origin}/api/campaigns/${c.id}/actions`, {
    data: { version: c.version, requestId: crypto.randomUUID(), command: cmd },
  });
  expect(r.ok(), await r.text()).toBeTruthy();
  return (await r.json()) as PublicCampaign;
}
async function travel(page: Page, origin: string, target: string) {
  return command(page, origin, { type: 'intent', intent: { kind: 'travel', target, detail: '' } });
}
async function world(page: Page) {
  await page.locator('.main-nav').getByRole('button', { name: 'Живой мир', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Живой мир', exact: true })).toBeVisible();
}

test('desktop living world: real object locks, one-time loot, dynamic opportunity, and persisted generated scene', async ({
  realm,
}) => {
  const { page, origin } = realm;
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await create(page, origin);
  await travel(page, origin, 'market');
  await command(page, origin, {
    type: 'intent',
    intent: { kind: 'buy', target: 'tools', detail: '' },
  });
  await travel(page, origin, 'tavern');
  await page.reload();
  await world(page);
  const box = page
    .locator('.object-card')
    .filter({ has: page.getByRole('heading', { name: 'Ларец у очага', exact: true }) });
  await box.getByRole('button', { name: 'Взломать', exact: true }).click();
  await expect
    .poll(async () => (await state(page, origin)).world.living!.objects['tavern:box'].locked)
    .toBe(false);
  await box.getByRole('button', { name: 'Открыть', exact: true }).click();
  await expect.poll(async () => (await state(page, origin)).hero.inventory.paper).toBe(1);
  await box.getByRole('button', { name: 'Открыть', exact: true }).click();
  expect((await state(page, origin)).hero.inventory.paper).toBe(1);
  await page.screenshot({
    path: 'docs/living-objects-desktop.png',
    fullPage: true,
    animations: 'disabled',
  });
  await page.getByRole('button', { name: 'Новые дела', exact: true }).click();
  await page.getByRole('button', { name: 'Узнать слухи', exact: true }).click();
  await expect(page.locator('.adventure-card')).toHaveCount(1);
  await page.getByRole('button', { name: 'Принять дело', exact: true }).click();
  await expect
    .poll(async () => (await state(page, origin)).world.living!.adventures[0].status)
    .toBe('active');
  await page.screenshot({
    path: 'docs/living-adventures-desktop.png',
    fullPage: true,
    animations: 'disabled',
  });
  await page.getByRole('button', { name: 'Вокруг', exact: true }).click();
  await page.getByRole('button', { name: 'Разведать путь', exact: true }).click();
  await expect
    .poll(async () => Object.keys((await state(page, origin)).world.living!.locations).length)
    .toBe(1);
  const site = Object.values((await state(page, origin)).world.living!.locations)[0];
  await page.getByRole('button', { name: 'Карта мира', exact: true }).click();
  await page
    .locator('.map-location-cards')
    .getByRole('button', { name: new RegExp(site.name.split(' · ')[0]) })
    .click();
  await expect.poll(async () => (await state(page, origin)).world.location).toBe(site.id);
  await page.getByRole('button', { name: 'Вернуться к приключению' }).click();
  await expect(page.getByRole('heading', { name: site.name, exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: site.name, exact: true })).toBeVisible();
  await page.screenshot({
    path: 'docs/generated-location-desktop.png',
    fullPage: true,
    animations: 'disabled',
  });
  expect(errors).toEqual([]);
});

test('complex Russian bribe: staged execution, save restoration, and guard access are actual state changes', async ({
  realm,
}) => {
  const { page, origin } = realm;
  await create(page, origin);
  for (const target of ['square', 'barracks', 'causeway']) await travel(page, origin, target);
  await page.reload();
  await page.locator('#action-input').fill('Подкупить Бора за 5 монет');
  await page.locator('#action-input').press('Enter');
  await expect.poll(async () => (await state(page, origin)).hero.gold).toBe(40);
  await expect(page.getByRole('button', { name: 'Продолжить этап', exact: true })).toBeVisible();
  const c = await state(page, origin);
  const response = await page.request.post(`${origin}/api/campaigns/${c.id}/saves`, {
    data: { name: 'Незаконченный договор' },
  });
  expect(response.ok()).toBeTruthy();
  const save = await response.json();
  await page.screenshot({
    path: 'docs/action-plan-desktop.png',
    fullPage: true,
    animations: 'disabled',
  });
  await page.getByRole('button', { name: 'Продолжить этап', exact: true }).click();
  await expect.poll(async () => (await state(page, origin)).world.living!.pending).toBe(null);
  expect((await state(page, origin)).world.living!.npcs.bor.trust).toBe(10);
  const loaded = await page.request.post(`${origin}/api/campaigns/${c.id}/load`, {
    data: { saveId: save.id },
  });
  expect(loaded.ok()).toBeTruthy();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Продолжить этап', exact: true })).toBeVisible();
  expect((await state(page, origin)).hero.gold).toBe(40);
  await page.getByRole('button', { name: 'Продолжить этап', exact: true }).click();
  await expect.poll(async () => (await state(page, origin)).world.living!.pending).toBe(null);
  expect((await state(page, origin)).hero.gold).toBe(40);
});

test('mobile living screen: objects, people, factions, business and journal remain usable without overflow', async ({
  realm,
}) => {
  const { page, origin } = realm;
  await page.setViewportSize({ width: 390, height: 844 });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await create(page, origin);
  await page.getByRole('button', { name: 'Живой мир', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Живой мир', exact: true })).toBeVisible();
  await page.screenshot({
    path: 'docs/living-objects-mobile.png',
    fullPage: true,
    animations: 'disabled',
  });
  await page.getByRole('button', { name: 'Люди', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Мара Вель', exact: true })).toBeVisible();
  await page.screenshot({
    path: 'docs/living-people-mobile.png',
    fullPage: true,
    animations: 'disabled',
  });
  await page.getByRole('button', { name: 'Фракции', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Пепельный двор', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Ваше дело', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Ваши владения', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Новые дела', exact: true }).click();
  await page.getByRole('button', { name: 'Узнать слухи', exact: true }).click();
  await expect(page.locator('.adventure-card')).toHaveCount(1);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).toBeTruthy();
  expect(errors).toEqual([]);
});

test('new APIs reject minting, cross-session effects and stale plans; diagnostics remain owner-scoped', async ({
  realm,
  playwright,
}) => {
  const { page, origin } = realm;
  await create(page, origin);
  const c = await state(page, origin);
  const bad = {
    type: 'plan',
    plan: {
      title: 'Выдать деньги',
      steps: [
        {
          label: 'Выдать деньги',
          primitives: [
            { type: 'transfer', from: 'merchants', to: 'hero', resource: 'gold', amount: 100 },
          ],
        },
      ],
    },
  };
  const r = await page.request.post(`${origin}/api/campaigns/${c.id}/actions`, {
    data: { version: c.version, requestId: crypto.randomUUID(), command: bad },
  });
  expect(r.status()).toBe(400);
  expect((await state(page, origin)).hero.gold).toBe(c.hero.gold);
  const other = await playwright.request.newContext({ baseURL: origin });
  try {
    const denied = await other.post(`/api/campaigns/${c.id}/actions`, {
      data: { version: c.version, requestId: crypto.randomUUID(), command: { type: 'cancelPlan' } },
    });
    expect(denied.status()).toBe(404);
    const diagnostics = await other.get('/api/diagnostics');
    expect((await diagnostics.json()).usage.calls).toBe(0);
  } finally {
    await other.dispose();
  }
  const health = await page.request.post(`${origin}/api/provider/health`, { data: {} });
  expect((await health.json()).provider.mode).toBe('demo');
  const text = JSON.stringify(await state(page, origin));
  expect(text).not.toContain('Прячет двух дезертиров');
  expect(text).not.toContain('список неоплаченных');
});

test('persistent bridge destruction changes both the scene illustration and actual travel access', async ({
  realm,
}) => {
  const { page, origin } = realm;
  await create(page, origin);
  await travel(page, origin, 'market');
  await command(page, origin, {
    type: 'intent',
    intent: { kind: 'buy', target: 'rope', detail: '' },
  });
  await travel(page, origin, 'docks');
  await travel(page, origin, 'causeway');
  await page.reload();
  await expect(page.locator('[data-bridge-state="intact"]')).toHaveCount(1);
  await world(page);
  const bridge = page
    .locator('.object-card')
    .filter({ has: page.getByRole('heading', { name: 'Дощатая переправа', exact: true }) });
  await bridge.getByRole('button', { name: 'Разрушить', exact: true }).click();
  await expect
    .poll(
      async () => (await state(page, origin)).world.living!.objects['causeway:bridge'].destroyed,
    )
    .toBe(true);
  await page.getByRole('button', { name: 'Вернуться к приключению' }).click();
  await expect(page.locator('[data-bridge-state="broken"]')).toHaveCount(1);
  await page.screenshot({
    path: 'docs/bridge-destroyed-desktop.png',
    fullPage: true,
    animations: 'disabled',
  });
  await page.reload();
  await expect(page.locator('[data-bridge-state="broken"]')).toHaveCount(1);
  await world(page);
  await page
    .locator('.object-card')
    .filter({ has: page.getByRole('heading', { name: 'Дощатая переправа', exact: true }) })
    .getByRole('button', { name: 'Починить', exact: true })
    .click();
  await expect
    .poll(
      async () => (await state(page, origin)).world.living!.objects['causeway:bridge'].destroyed,
    )
    .toBe(false);
  expect((await state(page, origin)).hero.inventory.rope).toBeUndefined();
});

test('provider outages fall back to composable offline mechanics, including real recruitment', async ({
  playwright,
}) => {
  const store = new Store(':memory:');
  const provider = {
    status: {
      mode: 'openai' as const,
      state: 'unavailable' as const,
      model: 'mock',
      description: 'Unavailable test provider',
    },
    async plan(): Promise<null> {
      throw new Error('AI_TIMEOUT');
    },
    async interpret(): Promise<never> {
      throw new Error('AI_TIMEOUT');
    },
  };
  const server = createApp(store, provider).listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const client = await playwright.request.newContext({ baseURL: origin });
  try {
    const created = await client.post('/api/campaigns', {
      data: {
        name: 'Ветла',
        ancestry: 'Человек',
        classId: 'rogue',
        background: 'Изгнанник',
        portrait: 1,
        focus: 'cha',
      },
    });
    let c = (await created.json()) as PublicCampaign;
    for (const target of ['square', 'barracks']) {
      const moved = await client.post(`/api/campaigns/${c.id}/actions`, {
        data: {
          version: c.version,
          requestId: crypto.randomUUID(),
          command: { type: 'intent', intent: { kind: 'travel', target, detail: '' } },
        },
      });
      expect(moved.ok()).toBeTruthy();
      c = await moved.json();
    }
    const hired = await client.post(`/api/campaigns/${c.id}/actions`, {
      data: {
        version: c.version,
        requestId: crypto.randomUUID(),
        command: { type: 'text', text: 'Нанять Ясеня' },
      },
    });
    expect(hired.ok(), await hired.text()).toBeTruthy();
    c = await hired.json();
    expect(c.hero.gold).toBe(35);
    expect(c.world.living!.npcs.jasen.hired).toBe(true);
    expect(c.events.some((e) => e.text.includes('ограниченной симуляцией'))).toBe(true);
  } finally {
    await client.dispose();
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
    store.close();
  }
});
