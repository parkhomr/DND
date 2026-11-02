import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createCampaign, advanceTime } from '../server/rules';
import { resolve } from '../server/engine';
import { ensureLiving, createSite, offerAdventure } from '../server/living-world';
import { oneStep, checked, demoPlan } from '../server/demo-plans';
import { locationFor, npcsAt } from '../src/lib/world';
import { Store, publicState } from '../server/store';
import { interpretDemo } from '../server/interpreter';
import type { ActionPlan, Primitive } from '../src/lib/living-types';
import type { Campaign } from '../src/lib/types';
const high = (_min: number, max: number) => max,
  low = (min: number) => min;
function game() {
  return createCampaign({
    name: 'Ветла',
    ancestry: 'Человек',
    classId: 'rogue',
    background: 'Изгнанник',
    portrait: 1,
    focus: 'cha',
  });
}
function plan(c: Campaign, p: ActionPlan, rng = high) {
  resolve(c, { type: 'plan', plan: p }, undefined, rng);
}
function effect(c: Campaign, p: Primitive) {
  plan(c, oneStep('Действие', [p]));
}
function go(c: Campaign, target: string) {
  resolve(c, { type: 'intent', intent: { kind: 'travel', target, detail: '' } }, undefined, high);
}
test('complex bribe unfolds over separate turns with conserved gold and local memory', () => {
  const c = game();
  c.world.location = 'causeway';
  const l = ensureLiving(c),
    before = l.npcs.bor.gold;
  const p = demoPlan('Подкупить Бора за 5 монет', c)!;
  assert.equal(p.steps.length, 2);
  plan(c, p);
  assert.equal(c.hero.gold, 40);
  assert.equal(l.npcs.bor.gold, before + 5);
  assert.equal(l.pending!.index, 1);
  assert.equal(c.world.npcs.bor.memories.length, 0);
  resolve(c, { type: 'continue' }, undefined, high);
  assert.equal(l.pending, null);
  assert.equal(l.npcs.bor.trust, 10);
  assert.ok(c.world.npcs.bor.memories.some((m) => m.includes('договорённость')));
});
test('forged documents consume real materials, failures persist and do not auto-complete', () => {
  const c = game();
  c.hero.inventory.paper = 2;
  const p = checked('Подделать грамоту', 'craft', 'hero', {
    type: 'condition',
    target: 'hero',
    condition: 'forged',
    operation: 'apply',
  });
  plan(c, p, low);
  assert.equal(c.hero.inventory.paper, 1);
  assert.equal(c.world.living!.conditions.length, 0);
  assert.equal(c.world.living!.pending!.attempts, 1);
  resolve(c, { type: 'continue' }, undefined, high);
  assert.equal(c.hero.inventory.paper, undefined);
  assert.ok(c.world.living!.conditions.some((s) => s.id === 'forged'));
});
test('objects require tools and real locks, clues and loot do not duplicate', () => {
  const c = game(),
    id = 'tavern:box';
  const inspect = checked('Осмотреть', 'observe', id, {
    type: 'object',
    target: id,
    operation: 'inspect',
  });
  plan(c, inspect);
  assert.equal(c.world.living!.objects[id].used, false);
  assert.throws(
    () =>
      plan(c, checked('Вскрыть', 'craft', id, { type: 'object', target: id, operation: 'unlock' })),
    /Нужен набор/,
  );
  c.world.living!.pending = null;
  c.hero.inventory.tools = 1;
  plan(c, checked('Вскрыть', 'craft', id, { type: 'object', target: id, operation: 'unlock' }));
  effect(c, { type: 'object', target: id, operation: 'open' });
  const paper = c.hero.inventory.paper;
  effect(c, { type: 'object', target: id, operation: 'open' });
  assert.equal(c.hero.inventory.paper, paper);
  plan(c, inspect);
  assert.equal(c.world.living!.objects[id].used, true);
});
test('generated locations have connected persistent geography and deterministic stored layouts', () => {
  const c = game();
  c.world.location = 'forest';
  const site = createSite(c);
  assert.ok(locationFor(c).exits.includes(site.id));
  const before = JSON.stringify(c.world.living!.layouts[site.id]);
  go(c, site.id);
  go(c, 'forest');
  go(c, site.id);
  assert.equal(JSON.stringify(c.world.living!.layouts[site.id]), before);
  const restored = JSON.parse(JSON.stringify(c)) as Campaign;
  assert.equal(locationFor(restored).name, site.name);
  assert.equal(ensureLiving(restored).generation, 1);
});
test('bridge destruction and repair change travel geography in both directions', () => {
  const c = game();
  c.world.location = 'causeway';
  const target = 'causeway:bridge';
  plan(
    c,
    checked('Разрушить', 'athletics', target, { type: 'object', target, operation: 'destroy' }),
  );
  assert.equal(locationFor(c).exits.includes('farm'), false);
  assert.throws(() => go(c, 'farm'));
  c.hero.inventory.rope = 1;
  plan(c, checked('Починить', 'craft', target, { type: 'object', target, operation: 'repair' }));
  assert.ok(locationFor(c).exits.includes('farm'));
  assert.equal(c.hero.inventory.rope, undefined);
  go(c, 'farm');
  assert.ok(locationFor(c).exits.includes('causeway'));
});
test('generated adventure supports investigation, negotiated solution, treasury payout and no duplicate reward', () => {
  const c = game();
  const a = offerAdventure(c, 'investigation')!;
  effect(c, { type: 'adventure', target: a.id, operation: 'accept' });
  go(c, 'market');
  const clue = a.clues[0];
  plan(
    c,
    checked('Проверить запись', 'observe', clue, {
      type: 'object',
      target: clue,
      operation: 'inspect',
    }),
  );
  assert.equal(a.phase, 1);
  plan(
    c,
    checked('Договориться', 'persuade', 'silas', {
      type: 'relationship',
      target: 'silas',
      approach: 'bargain',
    }),
  );
  assert.equal(a.phase, 2);
  go(c, 'square');
  go(c, 'archive');
  const gold = c.hero.gold,
    treasury = c.world.living!.factions[a.payer].gold;
  effect(c, { type: 'adventure', target: a.id, operation: 'resolve' });
  assert.equal(a.status, 'completed');
  assert.equal(c.hero.gold, gold + a.reward);
  assert.equal(c.world.living!.factions[a.payer].gold, treasury - a.reward);
  assert.throws(() => effect(c, { type: 'adventure', target: a.id, operation: 'resolve' }));
  assert.equal(c.hero.gold, gold + a.reward);
});
test('hiring has wages, follows geography and ends when salary cannot be paid', () => {
  const c = game();
  c.world.location = 'barracks';
  effect(c, { type: 'recruit', target: 'jasen', operation: 'hire' });
  assert.equal(c.hero.gold, 35);
  assert.equal(c.world.living!.npcs.jasen.hired, true);
  go(c, 'square');
  assert.ok(npcsAt(c).includes('jasen'));
  c.hero.gold = 0;
  advanceTime(c, 1440);
  assert.equal(c.world.living!.npcs.jasen.hired, false);
  assert.equal(c.world.living!.npcs.jasen.location, 'barracks');
});
test('faction supply disruptions affect real prices and negotiated support changes them', () => {
  const c = game();
  advanceTime(c, 360);
  assert.ok(c.world.living!.market.disruption > 0);
  const before = c.world.living!.market.disruption;
  c.world.location = 'market';
  plan(
    c,
    checked('Переговоры', 'persuade', 'merchants', {
      type: 'faction',
      target: 'merchants',
      operation: 'negotiate',
    }),
  );
  assert.equal(c.world.living!.market.disruption, before - 1);
  assert.equal(c.world.flags.supplySecured, true);
});
test('private NPC secrets, wealth and unrevealed object clues are redacted', () => {
  const c = game();
  const full = ensureLiving(c);
  assert.ok(full.npcs.mara.secret);
  const p = publicState(c);
  assert.equal(p.world.living!.npcs.mara.secret, '');
  assert.deepEqual(p.world.living!.npcs.mara.knowledge, []);
  assert.equal(p.world.living!.npcs.silas.gold, 0);
  assert.equal(p.world.living!.objects['archive:ledger'].clue, '');
  assert.equal(JSON.stringify(p).includes(full.npcs.mara.secret), false);
});
test('forged resource transfers and unowned effects roll back atomically', () => {
  const store = new Store(':memory:');
  try {
    const owner = store.session(),
      c = game();
    store.create(owner, c);
    assert.throws(() =>
      store.transaction(owner, c.id, 0, 'mint', (state) =>
        plan(
          state,
          oneStep('Выдать деньги', [
            { type: 'transfer', from: 'merchants', to: 'hero', resource: 'gold', amount: 100 },
          ]),
        ),
      ),
    );
    assert.equal(store.get(owner, c.id).hero.gold, 45);
    assert.throws(() =>
      store.transaction(owner, c.id, 0, 'proto', (state) =>
        plan(
          state,
          oneStep('Предмет', [
            { type: 'transfer', from: 'hero', to: 'mara', resource: '__proto__', amount: 1 },
          ]),
        ),
      ),
    );
    assert.equal(store.get(owner, c.id).world.living!.pending, null);
  } finally {
    store.close();
  }
});
test('old campaign hydration preserves hero and snapshots and backs up a legacy database', () => {
  const dir = mkdtempSync(join(tmpdir(), 'lr-v2-'));
  const path = join(dir, 'old.sqlite');
  let store = new Store(path);
  try {
    const owner = store.session(),
      c = game();
    delete c.world.living;
    c.hero.gold = 17;
    store.create(owner, c);
    const save = store.save(owner, c.id, 'Старая история');
    store.db.exec('DROP TABLE living_migrations');
    store.close();
    store = new Store(path);
    assert.ok(readdirSync(dir).some((n) => n.includes('v1-backup')));
    const loaded = store.get(owner, c.id);
    assert.equal(loaded.hero.gold, 17);
    assert.equal(loaded.world.living!.schema, 2);
    assert.equal(store.load(owner, c.id, save).hero.gold, 17);
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('all costs in a combined plan are reserved before rolling, including hire fees', () => {
  const store = new Store(':memory:');
  try {
    const owner = store.session(),
      c = game();
    c.world.location = 'barracks';
    store.create(owner, c);
    assert.throws(
      () =>
        store.transaction(owner, c.id, 0, 'overdraw', (state) =>
          plan(
            state,
            oneStep('Найм и подарок', [
              { type: 'transfer', from: 'hero', to: 'jasen', resource: 'gold', amount: 40 },
              { type: 'recruit', target: 'jasen', operation: 'hire' },
            ]),
          ),
        ),
      /Совокупный расход/,
    );
    assert.equal(store.get(owner, c.id).hero.gold, 45);
    assert.equal(store.get(owner, c.id).world.living!.npcs.jasen.hired, false);
  } finally {
    store.close();
  }
});
test('NPC routines close the market at night without teleporting knowledge from another town', () => {
  const c = game();
  c.world.npcs.oren.memories.push('Дальнее событие');
  advanceTime(c, 120);
  assert.equal(c.world.living!.npcs.silas.location, 'tavern');
  c.world.location = 'market';
  assert.throws(
    () =>
      resolve(
        c,
        { type: 'intent', intent: { kind: 'buy', target: 'potion', detail: '' } },
        undefined,
        high,
      ),
    /Торговец ушёл/,
  );
  assert.equal(
    c.world.living!.npcs.silas.knowledge.some((k) => k.includes('Дальнее событие')),
    false,
  );
});
test('wanted travelers need meaningful bribery or preparation to cross the guard checkpoint', () => {
  const c = game();
  c.world.location = 'causeway';
  c.world.wanted = 4;
  assert.throws(() => go(c, 'farm'), /Страж гати/);
  plan(c, demoPlan('Подкупить Бора за 5 монет', c)!);
  resolve(c, { type: 'continue' }, undefined, high);
  go(c, 'farm');
  assert.equal(c.world.location, 'farm');
  assert.equal(c.hero.gold, 40);
});
test('a heist can be resolved by negotiating a copy rather than breaking its container', () => {
  const c = game();
  const a = offerAdventure(c, 'heist')!;
  effect(c, { type: 'adventure', target: a.id, operation: 'accept' });
  const clue = c.world.living!.objects[a.clues[0]];
  c.world.location = clue.location;
  plan(
    c,
    checked('Найти подтверждение', 'observe', clue.id, {
      type: 'object',
      target: clue.id,
      operation: 'inspect',
    }),
  );
  c.world.location = 'archive';
  plan(
    c,
    checked('Договориться о копии', 'persuade', 'dina', {
      type: 'relationship',
      target: 'dina',
      approach: 'bargain',
    }),
  );
  assert.equal(a.phase, 2);
  assert.equal(c.world.living!.objects['archive:cabinet'].locked, true);
});

test('witnessed public news reaches city NPCs after a scheduled delay but not remote forest NPCs', async () => {
  const { crime } = await import('../server/rules');
  const c = game();
  crime(c, 'Публичное происшествие у таверны', 1);
  assert.equal(c.world.living!.npcs.dina.knowledge.length, 0);
  advanceTime(c, 119);
  assert.equal(c.world.living!.npcs.dina.knowledge.length, 0);
  advanceTime(c, 1);
  assert.ok(c.world.living!.npcs.dina.knowledge.some((x) => x.includes('Публичное происшествие')));
  assert.equal(
    c.world.living!.npcs.oren.knowledge.some((x) => x.includes('Публичное происшествие')),
    false,
  );
  assert.deepEqual(publicState(c).world.living!.rumorQueue, []);
});
test('a witnessed NPC death can seed a later murder investigation after news travels', () => {
  const c = game();
  c.world.npcs.iva.alive = false;
  c.world.npcs.mara.memories.push('Преступление: Ветла убил Ива Безымянная.');
  c.world.living!.rumorQueue!.push({
    text: 'Ива Безымянная погибает от руки путника.',
    origin: 'tavern',
    at: 120,
    delivered: false,
  });
  advanceTime(c, 120);
  const a = offerAdventure(c, 'investigation')!;
  assert.ok(a.title.includes('Ива Безымянная'));
  assert.equal(a.target, 'mara');
  assert.ok(a.premise.includes('смерти'));
});

test('a quest key has one actual owner, including theft before the authored dialogue', () => {
  const c = game();
  assert.equal(c.world.living!.npcs.iva.inventory.key, 1);
  plan(c, {
    title: 'Взять ключ',
    steps: [
      {
        label: 'Украсть ключ',
        primitives: [
          { type: 'check', skill: 'stealth', target: 'iva' },
          { type: 'transfer', from: 'iva', to: 'hero', resource: 'key', amount: 1 },
        ],
      },
    ],
  });
  assert.equal(c.hero.inventory.key, 1);
  assert.equal(c.world.living!.npcs.iva.inventory.key, 0);
  resolve(
    c,
    { type: 'intent', intent: { kind: 'talk', target: 'iva', detail: '' } },
    undefined,
    high,
  );
  assert.equal(c.hero.inventory.key, 1);
  assert.equal(c.world.living!.npcs.iva.inventory.key, 0);
});
test('materials cannot be consumed as imaginary healing or mana', () => {
  const c = game();
  c.hero.inventory.paper = 1;
  assert.throws(
    () =>
      resolve(
        c,
        { type: 'intent', intent: { kind: 'use', target: 'paper', detail: '' } },
        undefined,
        high,
      ),
    /материал/,
  );
  assert.equal(c.hero.inventory.paper, 1);
});

test('rent, upgrades, expenses and expiry use actual money and retain earned income', () => {
  const c = game();
  c.world.location = 'market';
  effect(c, { type: 'property', target: 'market:warehouse', operation: 'rent' });
  assert.equal(c.hero.gold, 37);
  const p = c.world.living!.properties['market:warehouse'];
  assert.equal(p.rentUntil, 1440);
  advanceTime(c, 120);
  assert.equal(c.hero.gold, 47);
  effect(c, { type: 'property', target: 'market:warehouse', operation: 'upgrade' });
  assert.equal(c.hero.gold, 12);
  assert.equal(p.level, 2);
  advanceTime(c, 120);
  assert.equal(c.hero.gold, 28);
  const before = c.hero.gold;
  advanceTime(c, 1440);
  assert.equal(p.owner, 'city');
  assert.ok(c.hero.gold > before);
  const after = c.hero.gold;
  advanceTime(c, 120);
  assert.equal(c.hero.gold, after);
});
test('AI usage is owner-scoped, persistent and unaffected by restoring a campaign snapshot', () => {
  const db = new Store(':memory:');
  try {
    const owner = db.session(),
      other = db.session(),
      c = game();
    db.create(owner, c);
    const save = db.save(owner, c.id, 'До запроса');
    db.recordUsage(owner, c.id, {
      calls: 1,
      inputTokens: 100,
      outputTokens: 50,
      estimatedUsd: 0.01,
    });
    db.load(owner, c.id, save);
    assert.equal(db.usage(owner)!.calls, 1);
    assert.equal(db.usage(other)!.calls, 0);
    assert.equal(db.usage(owner)!.estimatedUsd, 0.01);
  } finally {
    db.close();
  }
});

test('transfers cannot leave equipped weapons owned by someone else', () => {
  const c = game();
  assert.throws(
    () =>
      effect(c, {
        type: 'transfer',
        from: 'hero',
        to: 'mara',
        resource: c.hero.equipment.weapon,
        amount: 1,
      }),
    /надетый/,
  );
  assert.equal(c.hero.inventory[c.hero.equipment.weapon], 1);
});

test('action stages reject opening before unlocking and interactions after leaving the scene', () => {
  const db = new Store(':memory:');
  try {
    const owner = db.session(),
      c = game();
    c.hero.inventory.tools = 1;
    db.create(owner, c);
    const invalid: Primitive[][] = [
      [
        { type: 'check', skill: 'craft', target: 'tavern:box' },
        { type: 'object', target: 'tavern:box', operation: 'open' },
        { type: 'object', target: 'tavern:box', operation: 'unlock' },
      ],
      [
        { type: 'check', skill: 'persuade', target: 'mara' },
        { type: 'travel', target: 'market' },
        { type: 'relationship', target: 'mara', approach: 'help' },
      ],
    ];
    for (const primitives of invalid) {
      assert.throws(() =>
        db.transaction(owner, c.id, 0, crypto.randomUUID(), (s) =>
          plan(s, oneStep('Проверка порядка', primitives)),
        ),
      );
      const unchanged = db.get(owner, c.id);
      assert.equal(unchanged.world.location, 'tavern');
      assert.equal(unchanged.world.living!.objects['tavern:box'].locked, true);
      assert.equal(unchanged.version, 0);
    }
  } finally {
    db.close();
  }
});
test('splitting theft transfers cannot bypass the total per-attempt limit', () => {
  const c = game();
  assert.throws(
    () =>
      plan(
        c,
        oneStep('Разделённая кража', [
          { type: 'check', skill: 'stealth', target: 'mara' },
          { type: 'transfer', from: 'mara', to: 'hero', resource: 'gold', amount: 9 },
          { type: 'transfer', from: 'mara', to: 'hero', resource: 'gold', amount: 9 },
        ]),
      ),
    /девяти/,
  );
  assert.equal(c.hero.gold, 45);
});
test('destroyed businesses earn no income and do not accrue a hidden backlog', () => {
  const c = game();
  c.world.location = 'market';
  c.world.flags.supplySecured = true;
  effect(c, { type: 'property', target: 'market:warehouse', operation: 'rent' });
  const l = ensureLiving(c),
    property = l.objects['market:warehouse'];
  property.destroyed = true;
  const before = c.hero.gold;
  advanceTime(c, 240);
  assert.equal(c.hero.gold, before);
  property.destroyed = false;
  advanceTime(c, 120);
  assert.equal(c.hero.gold, before + 10);
});

test('the original theft command also transfers a finite NPC purse rather than minting money', () => {
  const c = game(),
    purse = ensureLiving(c).npcs.mara;
  const before = purse.gold;
  resolve(
    c,
    { type: 'intent', intent: { kind: 'steal', target: 'mara', detail: '' } },
    undefined,
    high,
  );
  assert.equal(c.hero.gold, 54);
  assert.equal(purse.gold, before - 9);
  const other = game();
  ensureLiving(other).npcs.mara.gold = 0;
  assert.throws(
    () =>
      resolve(
        other,
        { type: 'intent', intent: { kind: 'steal', target: 'mara', detail: '' } },
        undefined,
        high,
      ),
    /недостаточно/,
  );
  assert.equal(other.hero.gold, 45);
});
test('an unsupported murder investigation never becomes an attack or an unrelated container check', () => {
  const c = game();
  assert.equal(demoPlan('Я хочу расследовать убийство', c), null);
  const i = interpretDemo('Я хочу расследовать убийство', c);
  assert.equal(i.kind, 'improvise');
  resolve(c, { type: 'text', text: 'Я хочу расследовать убийство' }, i, high);
  assert.equal(c.combat, null);
  assert.equal(c.world.wanted, 0);
  assert.equal(c.hero.gold, 45);
});
