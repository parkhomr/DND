import { ITEMS, NPCS } from '../src/lib/content';
import { locationFor, npcsAt } from '../src/lib/world';
import {
  SKILL_ATTRIBUTES,
  SKILL_NAMES,
  type ActionPlan,
  type Primitive,
  type Skill,
} from '../src/lib/living-types';
import type { Campaign, LocationId } from '../src/lib/types';
import { actionPlanSchema } from './plan-schema';
import { check, crime, event, gainItem, secureRandom, takeItem, type Random } from './rules';
import { startCombat } from './combat';
import {
  adventureProgress,
  createSite,
  ensureLiving,
  offerAdventure,
  settleAdventure,
} from './living-world';
const REQUIRED: Partial<Record<Primitive['type'], Skill[]>> = {
  relationship: ['persuade', 'intimidate', 'deceive'],
  condition: ['stealth', 'deceive', 'craft', 'survival', 'observe'],
};
const localizedCondition = {
  disguised: 'Переодет',
  hidden: 'Незаметен',
  prepared: 'Подготовлен',
  warded: 'Под защитой',
  forged: 'Подложная грамота',
};
function error(reason: string, alternative: string): never {
  throw new Error(`${reason} ${alternative}`);
}
function near(c: Campaign, id: string) {
  if (!npcsAt(c).includes(id))
    error(
      'Собеседник отсутствует или мёртв.',
      'Найдите его в мире; действия на расстоянии недоступны.',
    );
}
function knownTarget(c: Campaign, id: string) {
  const l = ensureLiving(c);
  if (
    id === 'hero' ||
    npcsAt(c).includes(id) ||
    l.objects[id]?.location === c.world.location ||
    l.factions[id] ||
    l.adventures.some((a) => a.id === id)
  )
    return;
  error(
    'Указанная цель недоступна в текущей сцене.',
    'Осмотритесь или доберитесь до нужного места.',
  );
}
function expectedSkill(p: Primitive): Skill[] | null {
  if (p.type === 'condition' && p.operation === 'remove') return null;
  if (p.type === 'condition')
    return p.condition === 'hidden'
      ? ['stealth']
      : p.condition === 'disguised'
        ? ['deceive']
        : p.condition === 'warded'
          ? ['observe']
          : ['craft', 'survival'];
  if (p.type === 'relationship')
    return p.approach === 'threaten'
      ? ['intimidate']
      : p.approach === 'betray'
        ? ['deceive']
        : ['persuade'];
  if (p.type === 'object')
    return p.operation === 'open'
      ? null
      : p.operation === 'inspect'
        ? ['observe']
        : p.operation === 'destroy'
          ? ['athletics']
          : p.operation === 'unlock'
            ? ['craft', 'stealth']
            : ['craft', 'survival'];
  if (p.type === 'faction' && p.operation !== 'support')
    return p.operation === 'sabotage' ? ['stealth', 'deceive'] : ['persuade'];
  return REQUIRED[p.type] ?? null;
}
function preflight(c: Campaign, primitives: Primitive[]) {
  const l = ensureLiving(c);
  const checks = primitives.filter((p) => p.type === 'check');
  if (checks.length > 1)
    error('Один этап — одна значимая проверка.', 'Разделите намерение на несколько этапов.');
  const effects = primitives.filter((p) => !['check', 'fact'].includes(p.type));
  if (!effects.length)
    error(
      'Проверка должна вести к конкретному действию.',
      'Выберите объект, отношения, подготовку или другое доступное последствие.',
    );
  if (
    effects.filter((p) =>
      ['travel', 'combat', 'adventure', 'recruit', 'property', 'faction'].includes(p.type),
    ).length > 1
  )
    error(
      'Эти действия требуют отдельных этапов.',
      'Путешествие, найм и завершение дела нельзя сжать в один бросок.',
    );
  if (effects.some((p) => ['travel', 'combat'].includes(p.type)) && effects.length > 1)
    error(
      'Переход и начало боя требуют отдельного этапа.',
      'Завершите действия в этой сцене перед перемещением.',
    );
  const stolen = primitives.filter((p) => p.type === 'transfer' && p.from !== 'hero');
  if (stolen.reduce((total, p) => total + (p.type === 'transfer' ? p.amount : 0), 0) > 9)
    error(
      'За одну попытку нельзя украсть больше девяти единиц.',
      'Разделение перевода не увеличивает доступную добычу.',
    );
  for (const p of primitives) {
    if (p.type === 'fact') continue;
    if (p.type === 'check') {
      knownTarget(c, p.target);
      continue;
    }
    const required = expectedSkill(p);
    if (
      required &&
      !checks.some(
        (x) =>
          required.includes(x.skill) &&
          (x.target === ('target' in p ? p.target : 'hero') ||
            (p.type === 'condition' && x.target === 'hero')),
      )
    )
      error(
        'Для выбранного последствия нужна подходящая проверка.',
        'Используйте навык, связанный с целью, а не удобную характеристику.',
      );
    if (p.type === 'relationship') {
      near(c, p.target);
      if (c.world.npcs[p.target].relationship < -20 && p.approach !== 'threaten')
        error(
          'После причинённого вреда собеседник отказывается от переговоров.',
          'Сначала возместите ущерб подарком или помогите его союзникам.',
        );
      if (l.npcs[p.target].fear >= 70 && p.approach === 'help')
        error(
          'Собеседник слишком напуган, чтобы довериться словам.',
          'Отступите или сначала исправьте причинённый вред.',
        );
    }
    if (p.type === 'transfer') {
      if (
        p.from === p.to ||
        !['hero', ...npcsAt(c)].includes(p.from) ||
        !['hero', ...npcsAt(c)].includes(p.to)
      )
        error(
          'Перевод требует двух присутствующих владельцев.',
          'Фракционные выплаты оформляются через завершение дела.',
        );
      if (p.from !== 'hero' && p.to !== 'hero')
        error(
          'Вы не распоряжаетесь чужими кошельками.',
          'Переводите только свои средства или выполняйте условия сделки.',
        );
      if (
        p.from === 'hero' &&
        p.resource !== 'gold' &&
        Object.values(c.hero.equipment).includes(p.resource) &&
        p.amount >= (c.hero.inventory[p.resource] ?? 0)
      )
        error(
          'Нельзя передать последний надетый предмет.',
          'Сначала смените экипировку, чтобы не остаться с чужим оружием в руках.',
        );
      if (p.resource !== 'gold' && !Object.hasOwn(ITEMS, p.resource))
        error('Такого предмета нет в правилах.', 'Используйте существующий предмет из инвентаря.');
      const from = p.from === 'hero' ? c.hero : l.npcs[p.from];
      const balance = p.resource === 'gold' ? from.gold : (from.inventory[p.resource] ?? 0);
      if (balance < p.amount)
        error(
          'У владельца недостаточно средств или предметов.',
          'Уменьшите сумму или сначала получите необходимое.',
        );
      if (p.from !== 'hero') {
        if (
          p.amount > 9 ||
          !checks.some((x) => x.skill === 'stealth' && x.target === p.from) ||
          c.world.flags[`robbed_${p.from}`]
        )
          error(
            'Чужая собственность защищена.',
            'Кража требует скрытности, ограничена девятью единицами и не повторяется для одной жертвы.',
          );
      }
    }
    if (p.type === 'condition') {
      if (p.target !== 'hero')
        error(
          'Нельзя назначить состояние другому существу без соответствующей механики.',
          'Подготовьте себя или примените умение в бою.',
        );
      if (
        p.operation === 'apply' &&
        ['prepared', 'forged'].includes(p.condition) &&
        !(c.hero.inventory[p.condition === 'forged' ? 'paper' : 'rope'] > 0)
      )
        error(
          'Не хватает расходных материалов.',
          'Купите бумагу для документа или верёвку для ловушки.',
        );
      if (
        p.operation === 'apply' &&
        p.condition === 'warded' &&
        (c.hero.classId !== 'warden' || c.hero.mana < 2)
      )
        error('Оберег требует хранителя и двух маны.', 'Используйте другой способ подготовки.');
    }
    if (p.type === 'object') {
      const o = l.objects[p.target];
      if (!o || o.location !== c.world.location || !o.visible)
        error('Объект ещё не найден или находится в другом месте.', 'Осмотритесь в текущей сцене.');
      if (o.destroyed && !['inspect', 'repair'].includes(p.operation))
        error(
          'Объект разрушен.',
          'Попробуйте ремонт, если это переправа, или найдите другой путь.',
        );
      if (
        p.operation === 'open' &&
        o.locked &&
        !primitives
          .slice(0, primitives.indexOf(p))
          .some((x) => x.type === 'object' && x.target === o.id && x.operation === 'unlock')
      )
        error('Замок не открыт.', 'Сначала взломайте его с набором умельца.');
      if (['unlock', 'disarm'].includes(p.operation) && !c.hero.inventory.tools)
        error('Нужен набор умельца.', 'Купите его в Медных рядах.');
      if (
        p.operation === 'repair' &&
        (o.kind !== 'bridge' || !o.destroyed || !c.hero.inventory.rope)
      )
        error(
          'Ремонт возможен для разрушенного моста и требует верёвку.',
          'Проверьте состояние переправы и свои материалы.',
        );
      if (p.operation === 'set_trap' && !c.hero.inventory.rope)
        error('Для ловушки нужна верёвка.', 'Купите материалы на рынке.');
    }
    if (p.type === 'recruit') {
      near(c, p.target);
      if (!['jasen', 'oren'].includes(p.target))
        error(
          'У этого человека уже есть занятие и обязанности.',
          'Наймите Ясеня во дворе копий или попросите Орена сопровождать вас.',
        );
      const n = l.npcs[p.target];
      if (
        p.operation === 'hire' &&
        (n.hired || c.hero.gold < n.wage || c.world.npcs[p.target].relationship < 0 || n.fear >= 50)
      )
        error(
          'Найм невозможен: уже в отряде, нет оплаты или человек вам не доверяет.',
          'Проверьте отношения и деньги.',
        );
    }
    if (p.type === 'property') {
      const o = l.objects[p.target];
      if (!o || o.kind !== 'property' || o.location !== c.world.location || o.destroyed)
        error(
          'Недвижимость недоступна.',
          'Найдите свободную лавку или площадку в открытых землях.',
        );
      const prop = l.properties[p.target];
      if (p.operation === 'upgrade' && (!prop || prop.owner !== 'hero' || prop.level >= 3))
        error(
          'Улучшать можно только своё дело до третьего уровня.',
          'Сначала оформите собственность.',
        );
      if (p.operation !== 'upgrade' && prop?.owner === 'hero')
        error('Вы уже владеете этим местом.', 'Можно улучшить его.');
      if (p.operation === 'found' && (!c.hero.inventory.rations || !p.target.startsWith('site:')))
        error(
          'Для лагеря нужны открытое место и дорожные припасы.',
          'Разведайте новый путь и запаситесь едой.',
        );
      const price =
        p.operation === 'rent' ? 8 : p.operation === 'upgrade' ? 35 * (prop?.level ?? 1) : o.price;
      if (c.hero.gold < price)
        error(`Нужно ${price} монет.`, 'Накопите средства или рассмотрите аренду.');
    }
    if (p.type === 'faction') {
      const f = l.factions[p.target];
      if (!f || !f.territory.includes(c.world.location))
        error(
          'Влияние на фракцию требует присутствия на её территории.',
          'Отправьтесь к представителям или найдите связанное дело.',
        );
      if (['support', 'organize'].includes(p.operation) && c.hero.gold < 10)
        error(
          'Организация требует 10 монет на снабжение.',
          'Соберите средства или ведите переговоры.',
        );
      if (p.operation === 'organize' && !c.world.flags[`joined_${p.target}`])
        error('Фракция ещё не считает вас своим.', 'Сначала вступите в союз и заслужите доверие.');
    }
    if (p.type === 'adventure') {
      if (p.operation !== 'discover' && !l.adventures.some((a) => a.id === p.target))
        error('Этого дела нет в дневнике.', 'Узнайте слухи, прежде чем принимать обязательства.');
      if (p.operation === 'resolve') {
        const a = l.adventures.find((a) => a.id === p.target)!;
        if (
          a.phase !== 2 ||
          a.status !== 'active' ||
          !npcsAt(c).includes(a.giver) ||
          l.factions[a.payer].gold < a.reward
        )
          error(
            'Результат пока нельзя принять.',
            'Найдите свидетельство, решите препятствие и вернитесь к заказчику с доступной казной.',
          );
      }
    }
    if (p.type === 'travel') {
      if (
        c.world.location === 'causeway' &&
        ['farm', 'quarry'].includes(p.target) &&
        c.world.wanted >= 3 &&
        l.npcs.bor.trust < 10 &&
        !l.conditions.some((s) => ['forged', 'hidden'].includes(s.id) && s.charges > 0)
      )
        error(
          'Страж гати задерживает разыскиваемых.',
          'Договоритесь с Бором или подготовьте грамоту либо скрытый путь.',
        );
      if (!locationFor(c).exits.includes(p.target as LocationId))
        error(
          'Нет открытого соседнего пути.',
          'Откройте проход или выберите доступную дорогу на карте.',
        );
      if (p.target === 'crypt' && !c.hero.inventory.key)
        error('Крипта заперта.', 'Найдите ключ Ивы.');
    }
    if (p.type === 'combat' && p.target !== 'encounter' && !npcsAt(c).includes(p.target))
      error('Цель боя отсутствует.', 'Выберите противника в этой сцене.');
  }
  // Reserve every resource before rolling. Combining fees and transfers cannot overdraw a purse.
  const spend = new Map<string, number>();
  const reserve = (from: string, resource: string, amount: number) => {
    const k = from + '|' + resource;
    spend.set(k, (spend.get(k) ?? 0) + amount);
    const holder = from === 'hero' ? c.hero : l.npcs[from];
    const balance =
      resource === 'gold'
        ? holder.gold
        : resource === 'mana'
          ? c.hero.mana
          : (holder.inventory[resource] ?? 0);
    if (spend.get(k)! > balance)
      error(
        'Совокупный расход превышает имущество владельца.',
        'Уменьшите расходы: учитываются переводы, найм и все расходные материалы.',
      );
  };
  for (const p of primitives) {
    if (p.type === 'transfer') reserve(p.from, p.resource, p.amount);
    if (p.type === 'condition' && p.operation === 'apply') {
      if (p.condition === 'forged') reserve('hero', 'paper', 1);
      if (p.condition === 'prepared') reserve('hero', 'rope', 1);
      if (p.condition === 'warded') reserve('hero', 'mana', 2);
    }
    if (p.type === 'object' && ['repair', 'set_trap'].includes(p.operation))
      reserve('hero', 'rope', 1);
    if (p.type === 'recruit' && p.operation === 'hire')
      reserve('hero', 'gold', l.npcs[p.target].wage);
    if (p.type === 'property') {
      const o = l.objects[p.target],
        prop = l.properties[p.target];
      reserve(
        'hero',
        'gold',
        p.operation === 'rent' ? 8 : p.operation === 'upgrade' ? 35 * prop.level : o.price,
      );
      if (p.operation === 'found') reserve('hero', 'rations', 1);
    }
    if (p.type === 'faction' && ['support', 'organize'].includes(p.operation))
      reserve('hero', 'gold', 10);
  }
}
export function beginPlan(c: Campaign, plan: ActionPlan, rng: Random = secureRandom) {
  const l = ensureLiving(c);
  if (c.combat) error('Во время боя нельзя начинать большой план.', 'Используйте боевые действия.');
  if (l.pending)
    error(
      'У вас уже есть незавершённый план.',
      'Продолжите или отмените его перед новым намерением.',
    );
  const parsed = actionPlanSchema.parse(plan);
  l.pending = { plan: parsed, index: 0, attempts: 0, startedAt: c.world.tick };
  if (parsed.steps.length > 1)
    event(
      c,
      `Ваш замысел: ${parsed.title}. Этапов: ${parsed.steps.length}. За один ход разрешается только текущий этап.`,
      'system',
    );
  return continuePlan(c, rng);
}
export function continuePlan(c: Campaign, rng: Random = secureRandom) {
  const l = ensureLiving(c);
  const pending = l.pending;
  if (!pending) error('Сейчас нет незавершённого плана.', 'Опишите новое намерение.');
  if (c.combat) error('План приостановлен боем.', 'Завершите столкновение.');
  const step = pending.plan.steps[pending.index];
  preflight(c, step.primitives);
  const rollOp = step.primitives.find((p) => p.type === 'check');
  let success = true;
  const tags: string[] = [];
  if (rollOp?.type === 'check') {
    const risk = locationFor(c).danger;
    const suspicion =
      c.world.wanted >= 3 &&
      ['square', 'market', 'barracks', 'docks', 'archive'].includes(c.world.location)
        ? 2
        : 0;
    const dc =
      10 + risk + (rollOp.skill === 'deceive' || rollOp.skill === 'stealth' ? suspicion + 2 : 0);
    const condition = l.conditions.some((s) => s.id === 'disguised' || s.id === 'forged');
    const roll = check(
      c,
      SKILL_ATTRIBUTES[rollOp.skill],
      dc,
      SKILL_NAMES[rollOp.skill],
      rng,
      condition && ['deceive', 'stealth'].includes(rollOp.skill),
    );
    success = !!roll.success;
    tags.push(rollOp.skill);
    event(
      c,
      `${step.label}: ${success ? 'получилось' : 'пока не получилось'}. Сложность определена местом, риском и обстановкой.`,
      'narration',
      { roll },
    );
  }
  // Materials are spent on an attempt, not conjured by the plan.
  for (const p of step.primitives) {
    if (
      p.type === 'condition' &&
      p.operation === 'apply' &&
      ['prepared', 'forged'].includes(p.condition)
    )
      takeItem(c, p.condition === 'forged' ? 'paper' : 'rope');
    if (p.type === 'object' && ['repair', 'set_trap'].includes(p.operation)) takeItem(c, 'rope');
  }
  if (success) {
    for (const p of step.primitives) {
      switch (p.type) {
        case 'check':
          break;
        case 'fact':
          event(c, `Ваша заметка: ${p.text}.`);
          break;
        case 'transfer': {
          const from = p.from === 'hero' ? c.hero : l.npcs[p.from],
            to = p.to === 'hero' ? c.hero : l.npcs[p.to];
          if (p.resource === 'gold') {
            from.gold -= p.amount;
            to.gold += p.amount;
          } else {
            from.inventory[p.resource] -= p.amount;
            to.inventory[p.resource] = (to.inventory[p.resource] ?? 0) + p.amount;
          }
          if (p.from !== 'hero') c.world.flags[`robbed_${p.from}`] = true;
          event(
            c,
            `Передано: ${p.amount} ${p.resource === 'gold' ? 'монет' : ITEMS[p.resource].name}. ${p.from === 'hero' ? 'Ваше имущество уменьшилось' : 'Предметы взяты у владельца'}.`,
            'system',
          );
          if (p.from === 'hero') {
            c.world.npcs[p.to].relationship = Math.min(
              100,
              c.world.npcs[p.to].relationship + Math.min(5, Math.floor(p.amount / 5)),
            );
            l.npcs[p.to].trust = Math.min(100, l.npcs[p.to].trust + Math.min(5, p.amount));
          }
          break;
        }
        case 'relationship': {
          const n = l.npcs[p.target];
          const delta = p.approach === 'betray' ? -10 : p.approach === 'threaten' ? -3 : 5;
          c.world.npcs[p.target].relationship = Math.max(
            -100,
            Math.min(100, c.world.npcs[p.target].relationship + delta),
          );
          n.trust = Math.max(0, Math.min(100, n.trust + delta));
          if (p.approach === 'threaten') n.fear = Math.min(100, n.fear + 15);
          const memory = `${c.hero.name}: ${step.label}`;
          c.world.npcs[p.target].memories = [...c.world.npcs[p.target].memories, memory].slice(-12);
          n.knowledge = [...n.knowledge, memory].slice(-12);
          event(
            c,
            `${NPCS[p.target].name} запоминает ваш поступок. Доверие: ${n.trust}, страх: ${n.fear}.`,
            'dialogue',
            { speaker: NPCS[p.target].name },
          );
          tags.push(p.approach);
          if (n.trust >= 40 && !c.world.flags[`secret_${p.target}`]) {
            c.world.flags[`secret_${p.target}`] = true;
            event(c, n.secret, 'dialogue', { speaker: NPCS[p.target].name });
          }
          break;
        }
        case 'condition': {
          l.conditions = l.conditions.filter((x) => x.id !== p.condition);
          if (p.operation === 'apply') {
            l.conditions.push({
              id: p.condition,
              expires: c.world.tick + (p.condition === 'prepared' ? 240 : 120),
              charges: p.condition === 'prepared' ? 1 : 3,
            });
            if (p.condition === 'warded') c.hero.mana -= 2;
          }
          event(
            c,
            `${localizedCondition[p.condition]}: ${p.operation === 'apply' ? 'состояние получено' : 'состояние снято'}.`,
            'system',
          );
          tags.push(p.condition === 'prepared' ? 'prepared' : p.condition);
          break;
        }
        case 'object': {
          const o = l.objects[p.target];
          if (p.operation === 'inspect') {
            if (o.clue && !o.locked) {
              o.used = true;
              event(c, `Свидетельство: ${o.clue}`);
              tags.push('clue');
              if (!c.world.facts.includes(o.clue)) c.world.facts.push(o.clue);
            }
            event(
              c,
              `${o.label}: ${o.destroyed ? 'разрушено' : o.locked ? 'заперто' : o.opened ? 'открыто' : 'закрыто'}${o.trap ? ' · замечена ловушка' : ''}.`,
            );
          }
          if (p.operation === 'unlock') {
            o.locked = false;
            event(c, `${o.label}: замок открыт.`);
          }
          if (p.operation === 'disarm') {
            o.trap = false;
            event(c, `${o.label}: ловушка обезврежена.`);
          }
          if (p.operation === 'destroy') {
            o.destroyed = true;
            event(c, `${o.label}: разрушено. Изменение останется в мире.`);
            tags.push('force');
            if (npcsAt(c).length) crime(c, `Преступление: разрушено ${o.label}.`, 1);
          }
          if (p.operation === 'repair') {
            o.destroyed = false;
            o.opened = true;
            tags.push('repair');
            event(c, 'Переправа восстановлена. Дорога снова открыта.');
          }
          if (p.operation === 'set_trap') {
            l.conditions.push({ id: 'prepared', expires: c.world.tick + 240, charges: 1 });
            tags.push('prepared');
            event(c, 'Ловушка подготовлена для следующего столкновения.');
          }
          if (p.operation === 'open') {
            if (o.trap) {
              c.hero.hp = Math.max(1, c.hero.hp - 3);
              event(c, 'Необезвреженная ловушка наносит 3 урона.', 'system');
              o.trap = false;
            }
            if (!o.opened) {
              for (const [id, n] of Object.entries(o.loot)) gainItem(c, id, n);
              o.loot = {};
            }
            o.opened = true;
            event(
              c,
              `${o.label}: открыто. Содержимое передано в инвентарь, если оно ещё оставалось.`,
            );
            if (o.kind === 'passage' && !o.link) {
              const site = createSite(c);
              o.link = site.id;
            }
            if (o.owner !== 'city' && o.owner !== 'hero' && o.kind === 'container')
              crime(c, `Преступление: взломано имущество ${NPCS[o.owner]?.name ?? 'города'}.`, 1);
            tags.push('stealth');
          }
          break;
        }
        case 'recruit': {
          const n = l.npcs[p.target];
          if (p.operation === 'hire') {
            c.hero.gold -= n.wage;
            n.gold += n.wage;
            n.paidUntil = c.world.tick + 1440;
            n.hired = true;
            n.location = c.world.location;
            n.loyalty = Math.max(30, n.trust);
            event(
              c,
              `${NPCS[p.target].name} присоединяется. Оплачены сутки: ${n.wage} монет. Помощник поддерживает вас в бою.`,
              'system',
            );
          } else {
            n.hired = false;
            n.location = n.home;
            event(c, `${NPCS[p.target].name} возвращается к своим делам.`);
          }
          break;
        }
        case 'property': {
          const o = l.objects[p.target];
          const current = l.properties[p.target];
          const price =
            p.operation === 'rent' ? 8 : p.operation === 'upgrade' ? 35 * current.level : o.price;
          c.hero.gold -= price;
          if (l.npcs[o.owner]) l.npcs[o.owner].gold += price;
          else l.market.treasury += price;
          if (p.operation === 'found') takeItem(c, 'rations');
          if (p.operation === 'upgrade') current.level++;
          else
            l.properties[p.target] = {
              id: o.id,
              owner: 'hero',
              level: 1,
              rentUntil: p.operation === 'rent' ? c.world.tick + 1440 : 0,
              nextIncome: c.world.tick + 120,
              expenses: 4,
            };
          o.owner = 'hero';
          event(
            c,
            `Оформлено: ${o.label}. −${price} монет. Доход и расходы учитываются каждые два часа.`,
            'system',
          );
          break;
        }
        case 'faction': {
          const f = l.factions[p.target];
          const publicFaction = c.world.factions.find((x) => x.id === p.target)!;
          if (p.operation === 'support' || p.operation === 'organize') {
            c.hero.gold -= 10;
            f.gold += 10;
            f.supplies += 4;
            publicFaction.reputation += 5;
            publicFaction.progress = Math.min(100, publicFaction.progress + 5);
            if (p.operation === 'organize') c.world.flags[`organization_${p.target}`] = true;
          }
          if (p.operation === 'sabotage') {
            f.supplies = Math.max(0, f.supplies - 5);
            publicFaction.progress = Math.max(0, publicFaction.progress - 10);
            publicFaction.reputation -= 10;
          }
          if (p.operation === 'negotiate') {
            publicFaction.reputation += 5;
            f.relations.court = Math.min(100, (f.relations.court ?? 0) + 5);
            if (p.target === 'merchants') {
              l.market.disruption = Math.max(0, l.market.disruption - 1);
              c.world.flags.supplySecured = true;
            }
          }
          event(
            c,
            p.operation === 'support'
              ? `${publicFaction.name}: на снабжение передано 10 монет, запасы +4, влияние и репутация +5.`
              : p.operation === 'organize'
                ? `Внутри «${publicFaction.name}» оформлена ваша сеть. Взнос — 10 монет, снабжение +4. Союзники получили возможность действовать от вашего имени.`
                : p.operation === 'sabotage'
                  ? `${publicFaction.name}: сорвана отгрузка. Снабжение −5, влияние −10; фракция настроена против вас.`
                  : `${publicFaction.name}: достигнуто соглашение. Репутация +5${p.target === 'merchants' ? ', поставки стали надёжнее' : ''}.`,
            'system',
          );
          tags.push('support');
          break;
        }
        case 'adventure': {
          if (p.operation === 'discover') {
            offerAdventure(c);
            break;
          }
          const a = l.adventures.find((a) => a.id === p.target)!;
          if (p.operation === 'accept') {
            if (a.status !== 'offered')
              error('Это дело уже принято или закрыто.', 'Выберите другую возможность.');
            a.status = 'active';
            if (a.clues.every((id) => l.objects[id]?.used)) a.phase = 1;
            event(c, `Принято дело «${a.title}». Первый шаг — проверить свидетельство.`, 'system');
          }
          if (p.operation === 'abandon') {
            if (!['active', 'offered'].includes(a.status))
              error('Дело уже закрыто.', 'Найдите новую возможность.');
            a.status = 'abandoned';
            event(
              c,
              `Вы оставили дело «${a.title}». Мир продолжит жить без вашего участия.`,
              'system',
            );
          }
          if (p.operation === 'resolve') settleAdventure(c, a.id);
          break;
        }
        case 'travel': {
          c.world.location = p.target as LocationId;
          if (!c.world.visited.includes(c.world.location)) c.world.visited.push(c.world.location);
          for (const n of Object.values(l.npcs)) if (n.hired) n.location = c.world.location;
          event(c, locationFor(c).description);
          break;
        }
        case 'combat':
          if (p.target !== 'encounter')
            crime(c, `${c.hero.name}: преступление — нападение на ${NPCS[p.target].name}.`, 3);
          startCombat(c, rng, p.target === 'encounter' ? undefined : p.target);
          break;
      }
    }
    for (const p of step.primitives) if ('target' in p) adventureProgress(c, tags, p.target);
    pending.index++;
    pending.attempts = 0;
    if (pending.index >= pending.plan.steps.length) {
      if (pending.plan.steps.length > 1)
        event(c, `Замысел «${pending.plan.title}» завершён.`, 'system');
      l.pending = null;
    } else
      event(
        c,
        `Следующий этап: ${pending.plan.steps[pending.index].label}. Продолжите, когда будете готовы.`,
        'system',
      );
  } else {
    pending.attempts++;
    for (const p of step.primitives) {
      if (p.type === 'transfer' && p.from !== 'hero') {
        c.world.flags[`robbed_${p.from}`] = true;
        crime(c, 'Преступление: замечена попытка кражи.', 2);
      }
      if (p.type === 'relationship')
        l.npcs[p.target].trust = Math.max(0, l.npcs[p.target].trust - 2);
    }
    for (const a of l.adventures)
      if (a.status === 'active' && a.location === c.world.location) {
        a.attempts++;
        if (a.attempts >= 3) {
          a.status = 'failed';
          event(
            c,
            `«${a.title}»: после трёх провалов другая сторона отказалась от сделки.`,
            'system',
          );
        }
      }
    event(
      c,
      'Этап не выполнен. Можно подготовиться, сменить подход или отменить замысел.',
      'system',
    );
    if (pending.attempts >= 3) {
      l.pending = null;
      event(c, 'После трёх неудачных попыток план снят. Подготовьте другой подход.', 'system');
    }
  }
  l.lastPlan = { title: pending.plan.title, label: step.label, success, at: c.world.tick };
  return 10;
}
