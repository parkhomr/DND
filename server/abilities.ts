import { ABILITIES, TALENTS } from '../src/lib/abilities';
import type { Campaign, Enemy } from '../src/lib/types';
import { modifier } from '../src/lib/i18n';
import { ensureLiving } from './living-world';
import { dice, event, secureRandom, type Random } from './rules';
import { afterConsumable, finishCombatIfWon, lineOfSight } from './combat';
const distance = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
function condition(e: Enemy, id: string, rounds: number) {
  e.conditions = e.conditions?.filter((x) => x.id !== id) ?? [];
  e.conditions.push({ id, rounds });
}
export function chooseTalent(c: Campaign, id: string) {
  const l = ensureLiving(c);
  if (!Object.hasOwn(TALENTS, id) || l.talentPoints < 1 || l.talents.includes(id))
    throw new Error('Талант недоступен: нужен свободный выбор при повышении уровня.');
  l.talentPoints--;
  l.talents.push(id);
  if (id === 'vigor') {
    c.hero.maxHp += 4;
    c.hero.hp += 4;
  }
  if (id === 'channel') {
    c.hero.maxMana += 3;
    c.hero.mana += 3;
  }
  if (id === 'scout') c.hero.attributes.wis = Math.min(20, c.hero.attributes.wis + 1);
  event(c, `Выбран талант: ${TALENTS[id].name}. ${TALENTS[id].description}`, 'system');
}
export function useAbility(c: Campaign, id: string, target: string, rng: Random = secureRandom) {
  const b = c.combat;
  const a = Object.hasOwn(ABILITIES, id) ? ABILITIES[id] : undefined;
  if (!b || !a || a.classId !== c.hero.classId)
    throw new Error('Это умение недоступно вашему классу или вне боя.');
  b.cooldowns ??= {};
  if ((b.cooldowns[id] ?? 0) > b.round) throw new Error('Умение ещё восстанавливается.');
  if (c.hero.mana < a.cost) throw new Error(`Для умения нужно ${a.cost} маны.`);
  const self = ['rally', 'vanish', 'bloom'].includes(id);
  const enemy =
    b.enemies.find((e) => e.id === target && e.hp > 0) ?? b.enemies.find((e) => e.hp > 0);
  if (
    !self &&
    id !== 'cleave' &&
    id !== 'nova' &&
    (!enemy || distance(b.player, enemy) > a.range || !lineOfSight(b.tiles, b.player, enemy))
  )
    throw new Error('Цель слишком далеко или скрыта стеной.');
  const affected =
    id === 'cleave' || id === 'nova'
      ? b.enemies.filter(
          (e) => e.hp > 0 && distance(b.player, e) <= a.range && lineOfSight(b.tiles, b.player, e),
        )
      : enemy
        ? [enemy]
        : [];
  if (!self && !affected.length) throw new Error('В радиусе умения нет противников.');
  c.hero.mana -= a.cost;
  b.cooldowns[id] = b.round + a.cooldown;
  if (id === 'rally') {
    const heal = 2 + c.hero.level;
    c.hero.hp = Math.min(c.hero.maxHp, c.hero.hp + heal);
    b.guarded = true;
    event(c, `Несгибаемость: +${heal} здоровья и +3 к броне до следующего хода.`, 'combat');
  }
  if (id === 'bloom') {
    const heal = dice(
      6,
      'Цветущий оберег',
      modifier(c.hero.attributes.wis),
      undefined,
      'normal',
      rng,
    ).total;
    c.hero.hp = Math.min(c.hero.maxHp, c.hero.hp + heal);
    b.guarded = true;
    event(c, `Цветущий оберег: +${heal} здоровья и защитная стойка.`, 'combat');
  }
  if (id === 'vanish') {
    ensureLiving(c).conditions.push({
      id: 'combat_hidden',
      expires: c.world.tick + 10,
      charges: 1,
    });
    event(c, 'Вы исчезаете в тени. До следующего действия враги атакуют с помехой.', 'combat');
  }
  for (const e of affected) {
    if (self) break;
    let damage = 0;
    if (id === 'cleave' || id === 'nova')
      damage = dice(
        6,
        a.name,
        Math.max(0, modifier(c.hero.attributes[id === 'cleave' ? 'str' : 'int'])),
        undefined,
        'normal',
        rng,
      ).total;
    if (id === 'sand') {
      condition(e, 'blind', 2);
      event(c, `${e.name}: ослепление на 2 хода.`, 'combat');
    }
    if (id === 'roots') {
      const save = dice(
        20,
        'Спасбросок силы против корней',
        1,
        12 + modifier(c.hero.attributes.wis),
        'normal',
        rng,
      );
      event(
        c,
        save.success
          ? `${e.name} вырывается из корней.`
          : `${e.name} удерживается корнями два хода.`,
        'combat',
        { roll: save },
      );
      if (!save.success) condition(e, 'rooted', 2);
    }
    if (id === 'frost') {
      const save = dice(
        20,
        'Спасбросок против мороза',
        1,
        12 + modifier(c.hero.attributes.int),
        'normal',
        rng,
      );
      event(
        c,
        save.success ? `${e.name} уклоняется от осколка.` : `${e.name} поражён морозом.`,
        'combat',
        { roll: save },
      );
      if (!save.success) {
        damage = dice(
          6,
          a.name,
          Math.max(0, modifier(c.hero.attributes.int)),
          undefined,
          'normal',
          rng,
        ).total;
        condition(e, 'slowed', 2);
      }
    }
    if (damage) {
      e.hp = Math.max(0, e.hp - damage);
      event(c, `${a.name}: ${e.name} получает ${damage} урона.`, 'combat');
    }
    if (id === 'nova') {
      b.hazards ??= [];
      b.hazards.push({ x: e.x, y: e.y, type: 'fire', spent: false });
    }
  }
  if (!finishCombatIfWon(c)) afterConsumable(c, rng);
}
