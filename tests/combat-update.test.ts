import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ABILITIES } from '../src/lib/abilities';
import { createCampaign, xp } from '../server/rules';
import { startCombat, combatAction } from '../server/combat';
import { useAbility, chooseTalent } from '../server/abilities';
import { createSite } from '../server/living-world';
import { resolve } from '../server/engine';
import type { ClassId } from '../src/lib/types';
const high = (_min: number, max: number) => max,
  low = (min: number) => min;
function game(classId: ClassId = 'mage') {
  return createCampaign({
    name: 'Проверка',
    ancestry: 'Человек',
    classId,
    background: 'Наёмник',
    portrait: 0,
    focus: 'con',
  });
}
for (const [id, ability] of Object.entries(ABILITIES))
  test(`ability ${id}: real cost, cooldown, class restrictions and declared effect`, () => {
    const c = game(ability.classId);
    c.hero.maxHp = 100;
    c.hero.hp = 90;
    c.hero.maxMana = 50;
    c.hero.mana = 50;
    c.world.location = 'forest';
    startCombat(c, high);
    const b = c.combat!;
    b.enemies[0].x = 3;
    b.enemies[0].y = 4;
    b.enemies[0].hp = 1000;
    b.enemies[0].maxHp = 1000;
    const before = b.enemies[0].hp;
    useAbility(c, id, 'enemy-1', low);
    assert.equal(c.hero.mana, 50 - ability.cost);
    assert.ok(b.cooldowns![id] > b.round);
    assert.throws(() => useAbility(c, id, 'enemy-1', low), /восстанавливается/);
    if (['cleave', 'nova', 'frost'].includes(id)) assert.ok(b.enemies[0].hp < before);
    if (id === 'roots') assert.ok(b.enemies[0].conditions!.some((s) => s.id === 'rooted'));
    if (id === 'sand') assert.ok(b.enemies[0].conditions!.some((s) => s.id === 'blind'));
    if (id === 'rally') assert.equal(c.hero.hp, 93);
    if (id === 'bloom') assert.ok(c.hero.hp > 90);
    if (id === 'nova') assert.ok(b.hazards!.some((h) => h.type === 'fire'));
    const other = game(ability.classId === 'mage' ? 'warrior' : 'mage');
    other.world.location = 'forest';
    startCombat(other, high);
    assert.throws(() => useAbility(other, id, 'enemy-1', low), /недоступно/);
  });
test('ability cooldown expires by rounds and cannot be bypassed with low mana', () => {
  const c = game('rogue');
  c.hero.maxMana = 10;
  c.hero.mana = 10;
  c.world.location = 'forest';
  startCombat(c, high);
  c.combat!.enemies[0].x = 3;
  c.combat!.enemies[0].y = 4;
  useAbility(c, 'sand', 'enemy-1', low);
  while (c.combat!.round < c.combat!.cooldowns!.sand)
    combatAction(c, { kind: 'guard', target: '', detail: '' }, low);
  useAbility(c, 'sand', 'enemy-1', low);
  assert.equal(c.hero.mana, 8);
  c.hero.mana = 0;
  c.combat!.cooldowns!.sand = 0;
  assert.throws(() => useAbility(c, 'sand', 'enemy-1', low), /маны/);
});
test('level-up awards a real build choice and talent effects cannot be duplicated', () => {
  const c = game('warrior');
  const max = c.hero.maxHp;
  xp(c, 100);
  assert.equal(c.world.living!.talentPoints, 1);
  chooseTalent(c, 'vigor');
  assert.equal(c.hero.maxHp, max + 5 + Math.floor((c.hero.attributes.con - 10) / 2) + 4);
  assert.equal(c.world.living!.talentPoints, 0);
  assert.throws(() => chooseTalent(c, 'vigor'));
  assert.throws(() => chooseTalent(c, '__proto__'));
});
test('prepared ambush is consumed once and roots the first opponent', () => {
  const c = game('rogue');
  c.world.living!.conditions.push({ id: 'prepared', expires: 200, charges: 1 });
  c.world.location = 'forest';
  startCombat(c, high);
  assert.equal(c.combat!.enemies[0].hp, 9);
  assert.ok(c.combat!.enemies[0].conditions!.some((s) => s.id === 'rooted'));
  assert.equal(c.world.living!.conditions.find((s) => s.id === 'prepared')!.charges, 0);
});
test('archers attack from line of sight without approaching into melee', () => {
  const c = game('warrior');
  c.world.location = 'causeway';
  startCombat(c, high);
  c.combat!.enemies[0].x = 5;
  c.combat!.enemies[0].y = 4;
  const hp = c.hero.hp;
  combatAction(c, { kind: 'guard', target: '', detail: '' }, high);
  assert.equal(c.combat!.enemies[0].x, 5);
  assert.ok(c.hero.hp < hp);
});
test('a hired ally supports the player but never helps attack themselves', () => {
  const c = game('warrior');
  c.world.location = 'barracks';
  resolve(
    c,
    {
      type: 'plan',
      plan: {
        title: 'Найм',
        steps: [
          { label: 'Найм', primitives: [{ type: 'recruit', target: 'jasen', operation: 'hire' }] },
        ],
      },
    },
    undefined,
    high,
  );
  resolve(
    c,
    { type: 'intent', intent: { kind: 'attack', target: 'jasen', detail: '' } },
    undefined,
    high,
  );
  assert.equal(c.world.living!.npcs.jasen.hired, false);
});
test('generated battlefield hazards have a real single-use movement consequence', () => {
  const c = game();
  c.world.location = 'quarry';
  const site = createSite(c);
  c.world.location = site.id;
  startCombat(c, high);
  c.combat!.player = { x: 5, y: 4 };
  const hp = c.hero.hp;
  combatAction(c, { kind: 'move', target: '6,4', detail: '' }, high);
  assert.equal(c.hero.hp, hp - 2);
  assert.equal(c.combat!.hazards![0].spent, true);
});

test('new abilities can be expressed naturally in Russian without turning into a different spell', async () => {
  const { interpretDemo } = await import('../server/interpreter');
  const c = game('mage');
  c.world.location = 'forest';
  startCombat(c, high);
  const i = interpretDemo('Я применяю морозную иглу', c);
  assert.equal(i.kind, 'ability');
  assert.equal(i.target, 'frost');
  const mana = c.hero.mana;
  resolve(c, { type: 'text', text: 'Я применяю морозную иглу' }, i, low);
  assert.equal(c.hero.mana, mana - 2);
  assert.ok(c.combat!.cooldowns!.frost);
});
