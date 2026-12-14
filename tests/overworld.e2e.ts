import { test, expect } from '@playwright/test';
test('two players join, walk independently, share chat, and resume saved rooms', async ({
  browser,
  page,
}) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.getByRole('button', { name: 'Открытый мир · играть с друзьями' }).click();
  await page.getByLabel('Имя', { exact: true }).fill('Алиса');
  await page.getByRole('button', { name: 'Создать открытый мир' }).click();
  await expect(page.getByRole('img', { name: /Открытый мир/ })).toBeVisible();
  const code = (await page.getByRole('button', { name: /Код:/ }).innerText()).match(
    /[A-F0-9]{12}/,
  )![0];
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } }),
    friend = await context.newPage();
  try {
    await friend.goto('/#join=' + code);
    await friend.getByLabel('Имя', { exact: true }).fill('Борис');
    await expect(friend.getByLabel('Код приглашения')).toHaveValue(code);
    await friend.getByRole('button', { name: 'Присоединиться', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Отряд · 2' })).toBeVisible();
    await expect(page.locator('.realm-3d canvas')).toBeVisible();
    await expect(page.locator('.hero-tag')).toHaveCount(2);
    await expect(friend.locator('.hero-tag')).toHaveCount(2);
    const ride = async (client: typeof page, index: number) => {
      await client.locator('.atlas-open').click();
      await client.locator('.atlas section button').nth(index).click();
      await expect(client.locator('.atlas')).toHaveCount(0);
    };
    await ride(page, 4);
    await expect(friend.locator('.hero-tag')).toHaveCount(1);
    await ride(friend, 4);
    await expect(page.locator('.hero-tag')).toHaveCount(2);
    await expect(friend.locator('.hero-tag')).toHaveCount(2);
    await ride(friend, 0);
    await ride(page, 0);
    await expect(page.locator('.hero-tag')).toHaveCount(2);
    await page.getByText('В седло', { exact: false }).first().click();
    await expect(page.getByText(/Спешиться/)).toBeVisible();
    await page.getByText(/Курить коноплю/).click();
    await expect(page.locator('.gear-row')).toContainText('Вдохновение');
    await page.keyboard.down('KeyD');
    await page.waitForTimeout(550);
    await page.keyboard.up('KeyD');
    await expect(page.getByRole('img', { name: /Открытый мир/ })).not.toHaveAttribute(
      'aria-label',
      /Алиса: 12, 24/,
    );
    await expect(friend.getByRole('img', { name: /Открытый мир/ })).toHaveAttribute(
      'aria-label',
      /Борис: 12, 24/,
    );
    await friend.getByRole('button', { name: 'Двигаться ↓' }).click();
    await expect(friend.getByRole('img', { name: /Открытый мир/ })).toHaveAttribute(
      'aria-label',
      /Борис: 12, 25/,
    );
    await page.getByLabel('Сообщение отряду').fill('Встретимся у рощи');
    await page.getByRole('button', { name: 'Отправить', exact: true }).click();
    await expect(friend.locator('.ow-log')).toContainText('Встретимся у рощи');
    await page.locator('.guide-card').click();
    await page.getByRole('button', { name: /Идти сюда/ }).click();
    await expect(page.getByRole('img', { name: /Открытый мир/ })).toHaveAttribute(
      'aria-label',
      /Алиса: 17, 21/,
    );
    await page.getByRole('button', { name: 'Узнать о Колоколе' }).click();
    await expect(friend.locator('.ow-log')).toContainText('Моего сына Льва');
    await expect(friend.locator('.film-caption')).toContainText('Суд над эхом');
    await expect(page.locator('.film-caption')).toContainText('Суд над эхом');
    await page.locator('.film-caption button').click();
    await expect(friend.locator('.film-caption')).toBeVisible();
    await context.setOffline(true);
    await expect(friend.getByText('Восстанавливаем связь…')).toBeVisible();
    await context.setOffline(false);
    await expect(friend.getByText('Мир на связи')).toBeVisible();
    await page.getByRole('button', { name: 'Истории', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Колокол Пустоты' })).toBeVisible();
    await page.screenshot({ path: 'docs/overworld-desktop.png', fullPage: true });
    await friend.screenshot({ path: 'docs/overworld-mobile.png', fullPage: true });
    expect(
      await friend.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBeTruthy();
    await friend.goto('/');
    await friend.reload();
    await friend.getByRole('button', { name: 'Открытый мир · играть с друзьями' }).click();
    await friend.getByRole('button', { name: /Мир · Алиса/ }).click();
    await expect(friend.getByRole('img', { name: /Открытый мир/ })).toHaveAttribute(
      'aria-label',
      /Борис: 12, 25/,
    );
    expect(errors).toEqual([]);
  } finally {
    await context.close();
  }
});

test('local rules only: solve the case, finish the main story and return to the haunting', async ({
  page,
}) => {
  test.setTimeout(150000);
  const external: string[] = [];
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === '127.0.0.1') return route.continue();
    external.push(url.hostname);
    return route.abort();
  });
  await page.addInitScript(() => Object.defineProperty(crypto, 'randomUUID', { value: undefined }));
  await page.goto('/');
  await page.getByRole('button', { name: /Открытый мир/ }).click();
  await page.getByRole('button', { name: /Создать открытый мир/ }).click();
  const map = page.locator('.realm-3d');
  await expect(map).toBeVisible();
  await page.locator('.realm-3d canvas').click({ position: { x: 280, y: 320 } });
  await expect(map).toHaveAttribute('aria-label', /12, 24/);
  await page.keyboard.down('KeyW');
  await expect(page.locator('.house-note')).toContainText('Таверна');
  await page.keyboard.up('KeyW');
  await page.keyboard.down('KeyS');
  await expect(page.locator('.house-note')).toHaveCount(0);
  await page.keyboard.up('KeyS');
  await page.locator('.ow-improv summary').click();
  await page.getByLabel('Своё действие').fill('Играю на флейте');
  await page.getByRole('button', { name: 'Бросить d20' }).click();
  await expect(page.locator('.ow-log')).toContainText('Играю на флейте · d20');
  async function visit(name: string, coords: string, action: string) {
    await page.locator('.ow-destinations button').filter({ hasText: name }).click();
    await page
      .locator('.ow-place')
      .getByText(/Идти сюда/)
      .click();
    await expect(map).toHaveAttribute('aria-label', new RegExp(': ' + coords + '[.]'), {
      timeout: 35000,
    });
    await page.locator('.ow-choices button').filter({ hasText: action }).click();
    await expect(page.locator('.ow-choices button').filter({ hasText: action })).toHaveCount(0);
  }
  await visit('Архив', '19, 28', 'Сопоставить');
  await visit('склад', '35, 34', 'Освободить');
  await visit('Пристань', '25, 32', 'Осмотреть');
  await page.locator('.ow-choices button').filter({ hasText: 'Обвинить' }).click();
  await expect(page.locator('.ow-log')).toContainText('Капитан арестован');
  await visit('Хранительница', '17, 21', 'Узнать о Колоколе');
  await visit('Таверна', '12, 24', 'Защитить');
  await visit('Разлом', '56, 23', 'Освободить');
  await visit('погост', '30, 6', 'Прочитать');
  await visit('Дом без', '22, 8', 'Вернуть');
  await page.getByRole('button', { name: 'Истории' }).click();
  await expect(page.locator('.ow-quest').filter({ hasText: 'ЗАВЕРШЕНО' })).toHaveCount(3);
  expect(external).toEqual([]);
});

test('guardian acts in real time and permits movement during recovery', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Открытый мир/ }).click();
  await page.getByRole('button', { name: /Создать открытый мир/ }).click();
  await page.locator('.ow-destinations button').filter({ hasText: 'Роща' }).click();
  await page
    .locator('.ow-place')
    .getByText(/Идти сюда/)
    .click();
  await expect(page.locator('.realm-3d')).toHaveAttribute('aria-label', /9, 9\./, {
    timeout: 20000,
  });
  await page
    .locator('.ow-choices')
    .getByText(/Вызвать стража/)
    .click();
  await expect(page.locator('.combat-note')).toContainText('28 / 28');
  await page.locator('.quick-slots').getByText('Громовой удар').click();
  await expect(page.locator('.combat-note')).toContainText('16 / 28');
  await expect(page.locator('.combat-note')).toContainText('Выйдите из круга');
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('.realm-3d')).toHaveAttribute('aria-label', /9, 10/);
  await page.screenshot({ path: 'docs/tactical-realm.png' });
  await page
    .locator('.ow-choices')
    .getByText(/Заключить перемирие/)
    .click();
  await expect(page.locator('.combat-note')).toHaveCount(0);
});

test('atlas loads all nine landscapes and returns from a shared decision', async ({ page }) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && /shader|WebGL/i.test(msg.text())) errors.push(msg.text());
  });
  await page.setViewportSize({ width: 1440, height: 990 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Открытый мир · играть с друзьями' }).click();
  await page.getByLabel('Имя', { exact: true }).fill('Лира');
  await page.getByRole('button', { name: 'Создать открытый мир' }).click();
  const open = () => page.locator('.atlas-open').click();
  for (const i of [1, 2, 3, 4, 5, 6, 7, 8]) {
    await open();
    if (i === 1) await page.screenshot({ path: '/tmp/atlas.png' });
    await page.locator('.atlas section button').nth(i).click();
    await expect(page.locator('.realm-3d')).toHaveAttribute(
      'aria-label',
      new RegExp('Лира: ' + (80 * i + 32) + ', 33'),
    );
    await expect(page.locator('.hero-tag')).toHaveCount(1);
    await page.locator('.ow-map').screenshot({ path: '/tmp/biome' + i + '.png' });
  }
  await page.locator('.guide-card').click();
  await page.getByRole('button', { name: /Идти сюда/ }).click();
  await page.getByRole('button', { name: 'Повернуть часы к рассвету' }).click({ timeout: 25000 });
  await open();
  await expect(page.locator('.atlas')).toContainText('Город просыпается');
  await page.getByRole('button', { name: /Вернуться к повозке/ }).click();
  await expect(page.locator('.realm-3d')).toHaveAttribute('aria-label', /Лира: 672, 33/, {
    timeout: 25000,
  });
  await open();
  await page.locator('.atlas section button').first().click();
  await expect(page.locator('.realm-3d')).toHaveAttribute('aria-label', /Лира: 12, 24/);
  await page.reload();
  await page.getByRole('button', { name: /Открытый мир/ }).click();
  await page.getByRole('button', { name: /Мир · Лира/ }).click();
  await page.getByRole('button', { name: 'Истории', exact: true }).click();
  await page.getByText('Хроника решений и диалогов').click();
  await page.getByLabel('Искать в хронике').fill('Повернуть часы');
  await expect(page.locator('.ow-improv[open]')).toContainText('Город просыпается');
  expect(errors).toEqual([]);
});
