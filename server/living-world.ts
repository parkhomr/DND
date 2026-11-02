import { createHash } from 'node:crypto';
import { ITEMS, LOCATIONS, NPCS } from '../src/lib/content';
import { allLocations, locationFor, npcsAt } from '../src/lib/world';
import type { Campaign, LocationId } from '../src/lib/types';
import type { Adventure, LivingWorld, SceneObject } from '../src/lib/living-types';
import { event, generateLayout, xp } from './rules';
const own = (o: object, k: string) => Object.hasOwn(o, k);
const PRIVATE_LORE: Record<string, { goal: string; voice: string; secret: string }> = {
  bor: {
    goal: 'Пережить сезон караулов и рассчитаться с долгами',
    voice: 'Бюрократическое упрямство, простые обороты, неловко шутит о пошлинах.',
    secret: 'Сам оплатил ремонт моста из удержанного жалованья.',
  },
  mara: {
    goal: 'Сохранить дом для тех, кому некуда вернуться',
    voice: 'Короткие бытовые фразы, забота под видом недовольства, врачебная точность.',
    secret: 'Прячет двух дезертиров; не выдаст их без большого доверия.',
  },
  iva: {
    goal: 'Остановить звон, не отдав ученика звонаря двору',
    voice: 'Сдержанная, конкретная, избегает обещаний. Устала от собственного страха.',
    secret: 'Была ученицей последнего звонаря.',
  },
  rook: {
    goal: 'Вывести брата из-под приговора',
    voice: 'Насмешки, недоговорённости, но о брате говорит без шуток.',
    secret: 'Заключённый звонарь — его брат.',
  },
  silas: {
    goal: 'Сохранить торговлю, пока политики делят город',
    voice: 'Торг, практические сравнения, сухой юмор. Не называет цену дважды.',
    secret: 'Дал в долг людям по обе стороны городского конфликта.',
  },
  vesna: {
    goal: 'Сберечь людей раньше храмовой утвари',
    voice: 'Тепло и просто, без пророчеств; задаёт неудобные нравственные вопросы.',
    secret: 'Знает, как вынуть Печать, но боится ошибиться.',
  },
  oren: {
    goal: 'Найти дочь и больше никого не потерять в лесу',
    voice: 'Лаконичный наблюдатель, иногда сравнивает людей с лесными повадками.',
    secret: 'Семь лет не заходил в дом дочери из страха узнать правду.',
  },
  jasen: {
    goal: 'Заработать на протез для напарника',
    voice: 'Военный юмор, считает расстояния и оплату, ненавидит ненужный риск.',
    secret: 'Часть жалованья отдаёт семье погибшего товарища.',
  },
  dina: {
    goal: 'Не дать переписать историю города вместе с долговыми книгами',
    voice: 'Канцелярские обороты с иронией, точные даты, ценит проверяемые свидетельства.',
    secret: 'Хранит настоящую копию долговой книги за фальшивой полкой.',
  },
  tala: {
    goal: 'Вернуть докерам оплату за погибший груз',
    voice: 'Прямая, усталая, смешливая. Называет цену труда, а не славы.',
    secret: 'Втайне кормит семьи бастующих за собственные деньги.',
  },
};
function object(
  location: LocationId,
  key: string,
  kind: SceneObject['kind'],
  label: string,
  extra: Partial<SceneObject> = {},
): SceneObject {
  return {
    id: `${location}:${key}`,
    location,
    label,
    kind,
    x: 35,
    y: 55,
    locked: false,
    opened: false,
    destroyed: false,
    visible: true,
    trap: false,
    owner: 'city',
    price: 0,
    loot: {},
    clue: '',
    link: null,
    used: false,
    ...extra,
  };
}
function initialObjects(): Record<string, SceneObject> {
  const objects = [
    object('tavern', 'box', 'container', 'Ларец у очага', {
      x: 34,
      y: 48,
      locked: true,
      loot: { paper: 1 },
      clue: 'В долговой расписке имя докера зачёркнуто чужой рукой.',
    }),
    object('tavern', 'backdoor', 'passage', 'Дверь в писчий переулок', {
      x: 78,
      y: 32,
      locked: true,
      owner: 'mara',
      link: 'archive',
    }),
    object('square', 'notice', 'clue', 'Городские объявления', {
      x: 28,
      y: 56,
      clue: 'Приказ о хлебном налоге подписан за день до заседания совета.',
    }),
    object('market', 'warehouse', 'property', 'Пустая лавка под навесом', {
      x: 25,
      y: 65,
      price: 80,
      owner: 'silas',
    }),
    object('market', 'strongbox', 'container', 'Железный ящик Силаса', {
      x: 70,
      y: 50,
      locked: true,
      owner: 'silas',
      loot: { tools: 1, paper: 2 },
      clue: 'Платёж за пропавшую муку ушёл через подставного посредника.',
    }),
    object('temple', 'register', 'clue', 'Книга пожертвований', {
      x: 38,
      y: 60,
      clue: 'Храм дважды оплатил перевозку одного и того же груза.',
    }),
    object('forest', 'tracks', 'clue', 'Следы смолы на коре', {
      x: 32,
      y: 67,
      clue: 'Телегу с пристани отвели в сторону заброшенной дороги.',
    }),
    object('village', 'shed', 'container', 'Дверь старого амбара', {
      x: 62,
      y: 56,
      locked: true,
      loot: { rope: 2, rations: 2 },
      clue: 'В амбаре недавно ночевали люди в городских сапогах.',
    }),
    object('fortress', 'supply', 'container', 'Армейская кладовая', {
      x: 75,
      y: 54,
      locked: true,
      trap: true,
      loot: { potion: 1, rapier: 1 },
    }),
    object('crypt', 'thread', 'trap', 'Нить поперёк ступеней', {
      x: 30,
      y: 65,
      trap: true,
      clue: 'Нить натянута живым человеком, а не призраком.',
    }),
    object('cave', 'cache', 'container', 'Ящик геодезиста', {
      x: 45,
      y: 52,
      locked: true,
      trap: true,
      loot: { ether: 1, relic: 1 },
    }),
    object('docks', 'manifest', 'clue', 'Судовая ведомость', {
      x: 32,
      y: 55,
      clue: 'Ведомость обещает сорок мешков. В город въехало двадцать четыре.',
    }),
    object('barracks', 'orders', 'clue', 'Книга нарядов', {
      x: 40,
      y: 60,
      clue: 'В ночь пропажи груза стража получила приказ смотреть в другую сторону.',
    }),
    object('archive', 'ledger', 'clue', 'Реестр долгов', {
      x: 42,
      y: 52,
      clue: 'Одна печать перевёрнута: документ составлен не в городской канцелярии.',
    }),
    object('archive', 'cabinet', 'container', 'Шкаф с копиями', {
      x: 70,
      y: 58,
      locked: true,
      owner: 'dina',
      loot: { paper: 3 },
    }),
    object('causeway', 'bridge', 'bridge', 'Дощатая переправа', {
      x: 48,
      y: 65,
      opened: true,
      link: 'farm',
      clue: 'Опорные верёвки перерезаны со стороны города.',
    }),
    object('farm', 'mill', 'clue', 'Счёт мельника', {
      x: 45,
      y: 53,
      clue: 'Мельник согласен отдать запас зерна, если дорога будет безопасной.',
    }),
    object('quarry', 'shaft', 'passage', 'Замурованный ход', {
      x: 55,
      y: 50,
      locked: true,
      clue: 'Под свежей известью проступает старый знак Медного союза.',
    }),
  ];
  for (const loc of Object.values(LOCATIONS))
    objects.push(object(loc.id, 'explore', 'passage', 'Неизведанная тропа', { x: 18, y: 42 }));
  return Object.fromEntries(objects.map((o) => [o.id, o]));
}
export function ensureLiving(c: Campaign): LivingWorld {
  if (c.world.living?.schema === 2) {
    c.world.living.rumorQueue ??= [];
    return c.world.living;
  }
  const now = c.world.tick;
  const living: LivingWorld = {
    schema: 2,
    rumorQueue: [],
    locations: {},
    layouts: {},
    objects: initialObjects(),
    npcs: {},
    factions: {},
    adventures: [],
    properties: {},
    conditions: [],
    pending: null,
    lastPlan: null,
    nextRumor: Math.floor(now / 120) * 120 + 120,
    nextEconomy: Math.floor(now / 120) * 120 + 120,
    nextRoutine: Math.floor(now / 60) * 60 + 60,
    generation: 0,
    market: { stock: {}, treasury: 180, disruption: 0 },
    talents: [],
    talentPoints: Math.max(0, c.hero.level - 1),
  };
  for (const [id, npc] of Object.entries(NPCS)) {
    c.world.npcs[id] ??= { relationship: 0, memories: [], alive: true };
    const lore = PRIVATE_LORE[id];
    living.npcs[id] = {
      location: npc.location,
      home: id === 'silas' ? 'tavern' : npc.location,
      work: npc.location,
      occupation: npc.role,
      goal: lore.goal,
      voice: lore.voice,
      secret: lore.secret,
      gold: id === 'silas' ? 100 : 20,
      inventory:
        id === 'silas'
          ? { tools: 2, paper: 4 }
          : id === 'dina'
            ? { paper: 5 }
            : id === 'oren'
              ? { rope: 1, rations: 2 }
              : { bread: 1 },
      trust: Math.max(0, c.world.npcs[id].relationship),
      fear: 0,
      loyalty: 0,
      hired: false,
      wage: id === 'oren' ? 6 : 10,
      paidUntil: now,
      knowledge: c.world.npcs[id].memories.slice(-8),
      rumors: [],
    };
    if (id === 'iva' && !c.world.flags.met_iva && !c.hero.inventory.key && c.world.npcs.iva.alive)
      living.npcs[id].inventory.key = 1;
    if (id === 'vesna' && !c.world.flags.blessed && c.world.npcs.vesna.alive)
      living.npcs[id].inventory.charm = 1;
  }
  for (const f of c.world.factions)
    living.factions[f.id] = {
      gold: f.id === 'court' ? 240 : 120,
      supplies: 20,
      relations: Object.fromEntries(
        c.world.factions
          .filter((x) => x.id !== f.id)
          .map((x) => [x.id, x.id === 'court' && f.id === 'threads' ? -40 : 0]),
      ),
      territory:
        f.id === 'court'
          ? ['square', 'barracks']
          : f.id === 'merchants'
            ? ['market', 'docks']
            : f.id === 'flame'
              ? ['temple']
              : f.id === 'threads'
                ? ['archive']
                : [],
      operation: {
        kind:
          f.id === 'court'
            ? 'patrol'
            : f.id === 'merchants'
              ? 'supply'
              : f.id === 'threads'
                ? 'rescue'
                : 'tax',
        at: Math.floor(now / 360) * 360 + 360,
        resolved: false,
      },
      conflict:
        f.id === 'merchants'
          ? 'Старшие купцы хотят уступок двору; докеры требуют выплат.'
          : 'Члены спорят о цене следующей операции.',
    };
  for (const id of ['tools', 'paper', 'rope', 'rations', 'rapier', 'mantle']) {
    c.world.stock[id] ??= id === 'paper' ? 12 : 4;
  }
  c.world.living = living;
  if (c.world.flags.ownsTavern)
    living.properties.tavern = {
      id: 'tavern',
      owner: 'hero',
      level: 1,
      rentUntil: 0,
      nextIncome: Math.floor(now / 120) * 120 + 120,
      expenses: 4,
    };
  return living;
}
export function createSite(c: Campaign, from: LocationId = c.world.location) {
  const l = ensureLiving(c);
  if (Object.keys(l.locations).length >= 18)
    throw new Error(
      'Картографу нужно время: в этом регионе уже открыты 18 новых мест. Исследуйте известные пути.',
    );
  const existing = Object.values(l.locations).find(
    (x) => x.exits.includes(from) && !c.world.visited.includes(x.id),
  );
  if (existing) return existing;
  const index = l.generation++;
  const hash = createHash('sha256').update(`${c.id}:${from}:${index}`).digest();
  const biome = ['forest', 'village', 'farm'].includes(from)
    ? 'wood'
    : from === 'quarry' || from === 'cave'
      ? 'cave'
      : 'ruin';
  const labels =
    biome === 'wood'
      ? ['Ольховая застава', 'Смоляной хутор', 'Лесопилка у воды']
      : biome === 'cave'
        ? ['Кварцевый провал', 'Соляной зал', 'Нижняя штольня']
        : ['Затонувшая часовня', 'Двор без герба', 'Каменный приют'];
  const id = `site:${index}` as LocationId;
  const parent = locationFor(c, from);
  const site = {
    id,
    name: `${labels[hash[0] % labels.length]} · ${index + 1}`,
    subtitle:
      'Открытые земли · ' +
      (biome === 'wood' ? 'Лесная граница' : biome === 'cave' ? 'Подземные ходы' : 'Старые дороги'),
    description:
      biome === 'wood'
        ? 'Дым над деревьями оказался печной трубой. Хозяев нет, но кто-то чинит здесь дорогу. У бочки с водой лежит список неоплаченных работ.'
        : biome === 'cave'
          ? 'Проход заканчивается вырубленной в камне комнатой. На полу — рельсы, ящик с сухими спичками и свежие следы. Здесь добывали не только камень.'
          : 'Дворик закрыт от ветра. На стене остались отметки роста детей; у двери — новый замок. Кто-то решил сделать чужой забытый дом своим.',
    weather: biome === 'cave' ? 'Холодная капель' : 'Ветер стихает',
    danger: 1 + (hash[1] % 3),
    x: Math.max(5, Math.min(92, parent.x + (hash[2] % 19) - 9)),
    y: Math.max(6, Math.min(92, parent.y + (hash[3] % 19) - 9)),
    exits: [from],
    npcs: [],
    objects: [],
    suggestions: ['Осмотреть объекты', 'Исследовать находки', 'Подготовить ловушку'],
  };
  l.locations[id] = site;
  l.layouts[id] = generateLayout(c.id + id);
  const cache = object(id, 'cache', 'container', 'Сундук прежних хозяев', {
    locked: true,
    trap: hash[4] % 2 === 0,
    loot: biome === 'cave' ? { ether: 1, relic: 1 } : { rope: 1, rations: 2 },
    clue: 'Заказчик тайной перевозки пользовался знаком городского совета.',
  });
  l.objects[cache.id] = cache;
  const camp = object(id, 'camp', 'property', 'Площадка для поселения', {
    x: 68,
    y: 65,
    price: 60,
  });
  l.objects[camp.id] = camp;
  l.objects[id + ':explore'] = object(id, 'explore', 'passage', 'Тропа дальше', { x: 18, y: 42 });
  c.world.discovered.push(id);
  event(
    c,
    `Открыт новый путь: ${site.name}. Проходы, находки и изменения здесь сохранятся.`,
    'system',
  );
  return site;
}
const ADVENTURES: Record<
  Adventure['kind'],
  {
    title: string;
    premise: string;
    giver: string;
    location: LocationId;
    target: string;
    payer: string;
  }
> = {
  investigation: {
    title: 'Чья печать тяжелее',
    premise:
      'Дина нашла расписку за груз, который никто не получал. Назвать виновного легко; доказать — сложнее. Силас готов отвечать, если вы принесёте свидетельства.',
    giver: 'dina',
    location: 'market',
    target: 'silas',
    payer: 'merchants',
  },
  diplomacy: {
    title: 'Заработанное молчание',
    premise:
      'Тала требует зарплату для докеров. Купцы считают убытки. Между ними есть соглашение, которое обе стороны смогут назвать победой — если кто-нибудь его найдёт.',
    giver: 'tala',
    location: 'docks',
    target: 'tala',
    payer: 'merchants',
  },
  heist: {
    title: 'Книга, которую не сожгли',
    premise:
      'Сыч хочет вынести из архива список долгов. В нём есть имена невиновных. Украсть книгу, договориться о копии или заставить хранителя — ваш выбор.',
    giver: 'rook',
    location: 'archive',
    target: 'archive:cabinet',
    payer: 'threads',
  },
  defense: {
    title: 'Пока стоят опоры',
    premise:
      'На гати режут опорные верёвки. Возчики не могут ждать приказа. Ловушка, переговоры или бой помогут сохранить дорогу — но сначала нужны следы.',
    giver: 'jasen',
    location: 'causeway',
    target: 'causeway:bridge',
    payer: 'court',
  },
  exploration: {
    title: 'То, что оставили рабочим',
    premise:
      'Из карьера исчезла бригада. Наёмники предлагают обыскать штольню; Дина просит не трогать найденные бумаги. Далеко не всякая пропажа — убийство.',
    giver: 'dina',
    location: 'quarry',
    target: 'quarry:shaft',
    payer: 'flame',
  },
  trade: {
    title: 'Хлеб за честное слово',
    premise:
      'Мельник отдаст зерно городу, если ему возместят прошлую поставку. Пристань ждёт груза. Можно провести переговоры, оплатить риск или найти безопасный объезд.',
    giver: 'tala',
    location: 'farm',
    target: 'farm:mill',
    payer: 'merchants',
  },
};
export function offerAdventure(c: Campaign, preferred?: Adventure['kind']) {
  const l = ensureLiving(c);
  const active = l.adventures.filter((a) => a.status === 'active' || a.status === 'offered');
  if (active.length >= 4) return active[0];
  const kinds = Object.keys(ADVENTURES) as Adventure['kind'][];
  const offset =
    (c.world.flags.tax ? 1 : 0) +
    (c.world.wanted > 0 ? 2 : 0) +
    (c.world.flags.bellSealed ? 4 : 0) +
    (c.world.flags.daughterFound ? 1 : 0) +
    (c.world.flags.prisonerSaved ? 3 : 0);
  const kind = preferred ?? kinds[(l.adventures.length + offset) % kinds.length];
  const base = { ...ADVENTURES[kind] };
  const victim =
    kind === 'investigation'
      ? Object.keys(NPCS).find(
          (id) =>
            !c.world.npcs[id].alive &&
            l.npcs.dina.knowledge.some((k) => k.includes(NPCS[id].name) && k.includes('погиб')),
        )
      : undefined;
  if (victim) {
    base.title = `Последний день: ${NPCS[victim].name}`;
    base.premise = `Дина разбирает показания о смерти ${NPCS[victim].name}. Публичные слухи противоречат друг другу. Найдите свидетельство: признание, запугивание свидетеля и честное расследование приведут к разным отношениям с людьми.`;
    base.target =
      Object.keys(NPCS).find(
        (id) =>
          c.world.npcs[id].alive &&
          c.world.npcs[id].memories.some(
            (m) => m.includes(NPCS[victim].name) && m.includes('убил'),
          ),
      ) ?? 'dina';
    base.location = l.npcs[base.target].work;
  }
  if (!c.world.npcs[base.giver]?.alive) return null;
  const cycle = Math.floor(l.adventures.length / kinds.length) + 1;
  const id = `adventure:${l.adventures.length + 1}`;
  const evidence: Record<Adventure['kind'], string> = {
    investigation:
      'На расписке купца стоит печать за день до поступления груза. Силас должен объяснить, кто подписал бумагу.',
    diplomacy:
      'Ведомость докеров подтверждает три неоплаченные смены. У купцов есть товар, которым можно закрыть долг.',
    heist:
      'Архивная опись подтверждает: книга долгов хранится в шкафу, а хранитель Дина может сделать заверенную копию.',
    defense:
      'На опорах гати видны свежие надрезы. Это работа с берега: можно подготовить засаду или договориться о карауле.',
    exploration:
      'На краю штольни лежит список рабочих. Бригадир оставил пометку: люди ушли из-за невыплаченного жалованья.',
    trade:
      'Мельничная книга хранит старую накладную без оплаты. Договор с докерами даст мельнику гарантию следующего рейса.',
  };
  const clueId = `${base.location}:evidence-${l.adventures.length + 1}`;
  l.objects[clueId] = object(
    base.location,
    `evidence-${l.adventures.length + 1}`,
    'clue',
    `След нового дела № ${l.adventures.length + 1}`,
    {
      clue: victim
        ? `Свидетельство о смерти ${NPCS[victim].name}: показания подписаны ${NPCS[base.target].name}.`
        : evidence[kind],
    },
  );
  const a: Adventure = {
    id,
    kind,
    title: base.title + (cycle > 1 ? ` · дело ${cycle}` : ''),
    premise: base.premise,
    giver: base.giver,
    location: base.location,
    target: base.target,
    clues: [clueId],
    phase: 0,
    status: 'offered',
    deadline: c.world.tick + 720,
    reward: 25 + (cycle % 3) * 5,
    rewardXp: 35,
    payer: base.payer,
    solution: null,
    participants: {
      investigation: ['silas', 'dina'],
      diplomacy: ['tala', 'silas', 'bor'],
      heist: ['dina', 'rook'],
      defense: ['bor', 'jasen'],
      exploration: ['oren', 'dina'],
      trade: ['tala', 'silas', 'bor'],
    }[kind],
    attempts: 0,
  };
  l.adventures.push(a);
  event(
    c,
    `Новая возможность: «${a.title}». ${NPCS[a.giver].name} ищет помощи. Можно принять её в дневнике или пройти мимо.`,
    'system',
  );
  return a;
}
export function adventureProgress(c: Campaign, tags: string[], target: string) {
  const l = ensureLiving(c);
  for (const a of l.adventures.filter((a) => a.status === 'active')) {
    if (a.phase === 0 && tags.includes('clue') && a.clues.includes(target)) {
      a.phase = 1;
      event(
        c,
        `«${a.title}»: свидетельство найдено. Теперь нужен выход из положения — договор, скрытность, помощь или бой.`,
        'system',
      );
    } else if (
      a.phase === 1 &&
      (((target === a.target || (a.participants ?? []).includes(target)) &&
        (Object.hasOwn(NPCS, target)
          ? npcsAt(c).includes(target)
          : c.world.location === a.location)) ||
        ((tags.includes('combat') || (a.kind === 'defense' && tags.includes('prepared'))) &&
          c.world.location === a.location)) &&
      tags.some((t) =>
        [
          'persuade',
          'deceive',
          'stealth',
          'force',
          'repair',
          'prepared',
          'support',
          'combat',
          'bargain',
          'intimidate',
        ].includes(t),
      )
    ) {
      a.phase = 2;
      a.solution = tags.find((t) => t !== 'success') ?? 'помощь';
      event(
        c,
        `«${a.title}»: препятствие преодолено. Вернитесь к ${NPCS[a.giver].name} и обсудите итог.`,
        'system',
      );
    }
  }
}
export function settleAdventure(c: Campaign, id: string) {
  const l = ensureLiving(c);
  const a = l.adventures.find((a) => a.id === id);
  if (!a || a.status !== 'active' || a.phase !== 2)
    throw new Error(
      'Дело ещё не завершено. Найдите свидетельство, решите препятствие и вернитесь к заказчику.',
    );
  if (!npcsAt(c).includes(a.giver))
    throw new Error(`Найдите ${NPCS[a.giver].name}: только заказчик может принять результат.`);
  const treasury = l.factions[a.payer];
  if (treasury.gold < a.reward)
    throw new Error(
      'У фракции пока нет денег на награду. Дождитесь следующей операции или вернитесь позже.',
    );
  treasury.gold -= a.reward;
  c.hero.gold += a.reward;
  xp(c, a.rewardXp);
  a.status = 'completed';
  if (a.kind === 'defense') {
    const bridge = l.objects['causeway:bridge'];
    bridge.destroyed = false;
    bridge.opened = true;
    treasury.supplies = Math.max(0, treasury.supplies - 2);
    l.market.disruption = Math.max(0, l.market.disruption - 1);
  }
  if (a.kind === 'heist' && a.solution === 'persuade' && l.npcs.dina.inventory.paper > 0) {
    l.npcs.dina.inventory.paper--;
    c.hero.inventory.paper = (c.hero.inventory.paper ?? 0) + 1;
  }
  a.phase = 3;
  l.npcs[a.giver].trust = Math.min(100, l.npcs[a.giver].trust + 10);
  c.world.npcs[a.giver].relationship += 5;
  c.world.factions.find((f) => f.id === a.payer)!.reputation += 5;
  if (a.kind === 'trade' || a.kind === 'diplomacy') {
    l.market.disruption = Math.max(0, l.market.disruption - 1);
    c.world.flags.supplySecured = true;
  }
  const solution: Record<string, string> = {
    persuade: 'переговоры',
    deceive: 'хитрость',
    stealth: 'скрытное решение',
    force: 'применение силы',
    repair: 'ремонт',
    prepared: 'подготовка',
    support: 'помощь',
    combat: 'победа в бою',
    bargain: 'соглашение',
  };
  const fact = `Дело «${a.title}» решено: ${solution[a.solution ?? ''] ?? 'взаимопомощь'}. Заказчик выплатил ${a.reward} монет из казны «${c.world.factions.find((f) => f.id === a.payer)!.name}».`;
  c.world.facts.push(fact);
  event(c, fact, 'system');
}
export function itemPrice(c: Campaign, id: string) {
  if (!own(ITEMS, id)) throw new Error('Неизвестный товар.');
  const l = ensureLiving(c);
  const premium = c.world.flags.tax && id === 'bread' ? 2 : 0;
  const shortage = ['bread', 'rations', 'rope'].includes(id) ? l.market.disruption * 2 : 0;
  return ITEMS[id].price + premium + shortage;
}
export function simulateLiving(c: Campaign, before: number) {
  const l = ensureLiving(c);
  const now = c.world.tick;
  if (c.world.flags.ownsTavern && !l.properties.tavern)
    l.properties.tavern = {
      id: 'tavern',
      owner: 'hero',
      level: 1,
      rentUntil: 0,
      nextIncome: Math.floor(before / 120) * 120 + 120,
      expenses: 4,
    };
  for (const rumor of l.rumorQueue ?? []) {
    if (rumor.delivered || rumor.at > now) continue;
    rumor.delivered = true;
    const city = [
      'tavern',
      'square',
      'market',
      'temple',
      'docks',
      'barracks',
      'archive',
      'causeway',
    ];
    for (const [id, npc] of Object.entries(l.npcs)) {
      if (!c.world.npcs[id].alive) continue;
      if (
        npc.location === rumor.origin ||
        (city.includes(rumor.origin) && city.includes(npc.location))
      ) {
        npc.rumors = [...npc.rumors, rumor.text].slice(-4);
        npc.knowledge = [...npc.knowledge, rumor.text].slice(-12);
      }
    }
  }
  l.conditions = l.conditions.filter((s) => s.expires > now && s.charges > 0);
  if (now >= l.nextRoutine) {
    const hour = (20 + Math.floor(now / 60)) % 24;
    for (const [id, n] of Object.entries(l.npcs)) {
      if (n.hired) {
        n.location = c.world.location;
        continue;
      }
      const destination = id === 'silas' && (hour >= 22 || hour < 7) ? 'tavern' : n.work;
      if (!c.world.destroyed.includes(destination)) n.location = destination;
    }
    l.nextRoutine = Math.floor(now / 60) * 60 + 60;
  }
  for (const [id, f] of Object.entries(l.factions)) {
    if (now < f.operation.at) continue;
    const periods = Math.min(10, 1 + Math.floor((now - f.operation.at) / 360));
    f.operation.at += periods * 360;
    f.gold = Math.min(1000, f.gold + periods * 8);
    f.supplies = Math.max(0, f.supplies - periods);
    const publicFaction = c.world.factions.find((x) => x.id === id)!;
    if (id === 'merchants') {
      if (c.world.flags.supplySecured) {
        f.supplies += 5;
        c.world.stock.bread = (c.world.stock.bread ?? 0) + 2;
        c.world.stock.rations = (c.world.stock.rations ?? 0) + 1;
        c.world.stock.paper = (c.world.stock.paper ?? 0) + 1;
        l.market.disruption = Math.max(0, l.market.disruption - 1);
      } else {
        l.market.disruption = Math.min(3, l.market.disruption + 1);
        event(
          c,
          'Поставки задержаны. Припасы, хлеб и верёвки подорожали. Договор с докерами может изменить это.',
          'system',
        );
      }
    }
    if (id === 'court' && c.world.wanted >= 3) {
      publicFaction.progress = Math.min(100, publicFaction.progress + 5);
      event(
        c,
        'Двор усилил досмотр у дорог. Проверки обмана и скрытности в городе стали труднее.',
        'system',
      );
    }
    if (id === 'threads' && c.world.flags.prisonerSaved) {
      f.supplies += 3;
      publicFaction.reputation = Math.max(publicFaction.reputation, 15);
    }
  }
  for (const a of l.adventures) {
    if ((a.status === 'offered' || a.status === 'active') && now >= a.deadline) {
      a.status = 'failed';
      a.solution = 'Время истекло';
      l.factions[a.payer].supplies = Math.max(0, l.factions[a.payer].supplies - 2);
      event(
        c,
        `Возможность упущена: «${a.title}». Люди нашли другое решение — менее выгодное для вас.`,
        'system',
      );
    }
  }
  for (const p of Object.values(l.properties)) {
    if (p.owner !== 'hero') continue;
    const until = p.rentUntil ? Math.min(now, p.rentUntil) : now;
    const cycles = until >= p.nextIncome ? 1 + Math.floor((until - p.nextIncome) / 120) : 0;
    if (cycles) {
      p.nextIncome += cycles * 120;
      const net = Math.max(0, 8 + p.level * 6 - p.expenses - l.market.disruption * 2);
      const closed =
        l.objects[p.id]?.destroyed ||
        c.world.destroyed.includes(p.id === 'tavern' ? 'tavern' : l.objects[p.id]?.location);
      if (!closed) {
        c.hero.gold += cycles * net;
        event(
          c,
          `Ваше дело: доход ${cycles * (net + p.expenses)}, расходы ${cycles * p.expenses}. На руки ${cycles * net} монет.`,
          'system',
        );
      }
    }
    if (p.rentUntil && p.rentUntil <= now) {
      p.owner = 'city';
      if (l.objects[p.id]) l.objects[p.id].owner = p.id === 'market:warehouse' ? 'silas' : 'city';
      event(c, 'Срок аренды истёк. Для продолжения дела нужен новый договор.', 'system');
    }
  }
  for (const [id, n] of Object.entries(l.npcs)) {
    if (!c.world.npcs[id].alive) {
      n.hired = false;
      continue;
    }
    if (n.hired && n.loyalty < 20 && !c.combat) {
      n.hired = false;
      n.location = n.home;
      event(c, `${NPCS[id].name} уходит: ваши поступки разрушили доверие.`, 'system');
      continue;
    }
    if (!n.hired || now < n.paidUntil) continue;
    const days = 1 + Math.floor((now - n.paidUntil) / 1440);
    const wages = days * n.wage;
    if (c.hero.gold >= wages) {
      c.hero.gold -= wages;
      n.gold += wages;
      n.paidUntil += days * 1440;
      n.loyalty = Math.min(100, n.loyalty + 2);
      event(c, `${NPCS[id].name}: выплачено ${wages} монет жалованья.`, 'system');
    } else {
      n.hired = false;
      n.location = n.home;
      n.loyalty = Math.max(0, n.loyalty - 10);
      event(c, `${NPCS[id].name} уходит: вы не можете оплатить следующий день.`, 'system');
    }
  }
  if (now >= l.nextRumor) {
    l.nextRumor = Math.floor(now / 120) * 120 + 120;
    if (l.adventures.filter((a) => a.status === 'active' || a.status === 'offered').length < 4)
      offerAdventure(c);
  }
  l.nextEconomy = Math.floor(now / 120) * 120 + 120;
}
