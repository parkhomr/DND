import { regions, regionOf, stop, outposts, regionalTerrain, STRIDE, stories } from './regions';
import type { ClassId } from './types';
export const WORLD_WIDTH = 64,
  WORLD_HEIGHT = 44;
export type Point = { x: number; y: number };
export type Place = Point & {
  id: string;
  name: string;
  kind: 'town' | 'main' | 'horror' | 'detective' | 'wild';
  icon: string;
  description: string;
};
export const PLACES: Place[] = [
  {
    id: 'inn',
    name: 'Таверна «Тихий огонь»',
    x: 12,
    y: 23,
    kind: 'town',
    icon: '⌂',
    description: 'Тёплый очаг, бесплатный отдых и припасы. Отсюда дороги ведут во все стороны.',
  },
  {
    id: 'warden',
    name: 'Хранительница Вейра',
    x: 17,
    y: 20,
    kind: 'main',
    icon: '✦',
    description: 'Женщина держит детский плащ. Никто больше не помнит, кому он принадлежал.',
  },
  {
    id: 'grove',
    name: 'Роща первого света',
    x: 9,
    y: 8,
    kind: 'main',
    icon: '❋',
    description: 'Лесной страж охраняет печать корней. Он готов говорить, но не терпит угроз.',
  },
  {
    id: 'ruins',
    name: 'Пепельная крепость',
    x: 48,
    y: 10,
    kind: 'main',
    icon: '♜',
    description: 'Изгнанники стерегут печать огня. Её можно выкупить, украсть или взять в бою.',
  },
  {
    id: 'shrine',
    name: 'Затонувшее святилище',
    x: 48,
    y: 34,
    kind: 'main',
    icon: '◇',
    description: 'Печать прилива лежит среди холодных камней. Дух просит исцелить источник.',
  },
  {
    id: 'bell',
    name: 'Разлом Колокола',
    x: 56,
    y: 22,
    kind: 'main',
    icon: '◉',
    description: 'Колокол помнит всех, кого забыл город. Судьба Вейра зависит от вашего решения.',
  },
  {
    id: 'manor',
    name: 'Дом без рассвета',
    x: 22,
    y: 7,
    kind: 'horror',
    icon: '☾',
    description: 'Каждую ночь за запертой дверью поёт ребёнок. На окнах — отпечатки изнутри.',
  },
  {
    id: 'graves',
    name: 'Забытый погост',
    x: 30,
    y: 5,
    kind: 'horror',
    icon: '†',
    description: 'Имя на маленьком надгробии стёрто. В земле спрятана музыкальная шкатулка.',
  },
  {
    id: 'docks',
    name: 'Пристань пропавших писем',
    x: 25,
    y: 31,
    kind: 'detective',
    icon: '⚓',
    description: 'Курьер исчез. Капитан обвиняет лодочника, но следы рассказывают другую историю.',
  },
  {
    id: 'archive',
    name: 'Архив магистрата',
    x: 19,
    y: 27,
    kind: 'detective',
    icon: '▤',
    description: 'В накладных спрятан маршрут контрабанды. Чернила ещё не высохли.',
  },
  {
    id: 'warehouse',
    name: 'Старый склад',
    x: 35,
    y: 33,
    kind: 'detective',
    icon: '▣',
    description: 'За ящиками слышен стук. Здесь встречаются люди капитана.',
  },
  {
    id: 'camp',
    name: 'Лагерь вольных путников',
    x: 39,
    y: 19,
    kind: 'wild',
    icon: '△',
    description: 'Разведите костёр, обменяйте трофеи или просто отдохните вдали от города.',
  },
  {
    id: 'cache',
    name: 'Тропа искателей',
    x: 6,
    y: 35,
    kind: 'wild',
    icon: '✧',
    description: 'В корнях старого дуба спрятан забытый сундук.',
  },
];
PLACES.push(...outposts);
export function terrain(x: number, y: number): 'grass' | 'forest' | 'road' | 'water' | 'rock' {
  if (x >= STRIDE) return regionalTerrain(Math.floor(x / STRIDE), x % STRIDE, y);
  if (x < 1 || y < 1 || x >= WORLD_WIDTH - 1 || y >= WORLD_HEIGHT - 1) return 'rock';
  if (PLACES.some((p) => Math.abs(p.x - x) <= 1 && Math.abs(p.y - y) <= 1)) return 'road';
  if (y === 22 || x === 12 || y === 10 || y === 34 || x === 49 || x === 26) return 'road';
  if (x >= 32 && x <= 34 && y !== 22 && y !== 10 && y !== 34) return 'water';
  if (x > 53 && y < 14 && (x + y) % 7 < 4) return 'rock';
  return (x * 17 + y * 31) % 13 < 5 && (y < 18 || x < 10) ? 'forest' : 'grass';
}
export const walkable = (x: number, y: number) => !['water', 'rock'].includes(terrain(x, y));
export const distance = (a: Point, b: Point) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export interface Explorer extends Point {
  id: string;
  name: string;
  classId: ClassId;
  hp: number;
  maxHp: number;
  gold: number;
  potions: number;
  xp: number;
  edge?: number;
  discount?: boolean;
  lastIdea?: string;
  thinkUntil?: number;
  guardUntil?: number;
  guardReady?: number;
  attackReady?: number;
  skillReady?: number;
  timber?: number;
  cue?: { id: string; kind: string; target?: Point };
  lastSeen: number;
  riding?: boolean;
  stamina?: number;
  saddle?: number;
  weed?: number;
  focus?: number;
}
export interface WorldRoom {
  id: string;
  code: string;
  name: string;
  version: number;
  hearth?: Point;
  film?: { id: string; key: string; actor: string; at: number };
  host: string;
  players: Explorer[];
  flags: string[];
  log: { id: string; text: string }[];
  enemies: (Point & {
    tell?: Point & { at: number; power: number; target: string; radius: number; title: string };
    impact?: Point & { at: number };
    ready?: number;
    exposed?: number;
    threat?: string;
    id: string;
    name: string;
    hp: number;
    maxHp: number;
  })[];
}
export type RoomView = WorldRoom & { me: string };
export type WorldAction =
  | { type: 'travel'; region: number }
  | { type: 'walk'; dx: number; dy: number }
  | { type: 'move'; dx: number; dy: number }
  | { type: 'interact'; place: string; choice: string }
  | { type: 'technique' | 'guard'; target: string }
  | { type: 'attack'; target: string }
  | { type: 'idea'; text: string }
  | { type: 'check'; text: string; dc: number }
  | { type: 'gear'; use: 'mount' | 'stash' | 'take' | 'smoke' | 'buyWeed' }
  | { type: 'campfire'; mode: 'build' | 'rest' | 'pack' }
  | { type: 'forage' }
  | { type: 'aid'; target: string }
  | { type: 'potion' }
  | { type: 'chat'; text: string };
export function choices(room: WorldRoom, place: string): { id: string; label: string }[] {
  const has = (f: string) => room.flags.includes(f);
  const guardian = room.enemies.find((e) =>
    PLACES.some((p) => p.id === place && distance(e, p) === 0),
  );
  if (guardian) return [{ id: 'truce', label: 'Заключить перемирие и вернуться к переговорам' }];
  const buy: [string, string] = [
    'buy',
    has('ending:rule') ? 'Купить зелье · 4 золота' : 'Купить зелье · 8 золота',
  ];
  if (place.startsWith('lodge'))
    return [
      { id: 'rest', label: 'Отдохнуть у огня' },
      { id: 'buy', label: buy[1] },
    ];
  if (place.startsWith('site')) {
    const n = Number(place.slice(4));
    if (!stories[n] || has(place + ':0') || has(place + ':1')) return [];
    return stories[n].answers.map((label, i) => ({ id: String(i), label }));
  }
  if (place.startsWith('vista')) {
    if (has('seal:' + place) || has('peace:' + place)) return [];
    return [
      { id: 'observe', label: 'Пройти тихо и изучить повадки стража' },
      { id: 'fight', label: 'Бросить вызов стражу' },
    ];
  }
  const options: Record<string, [string, string][]> = {
    inn: [
      ...(has('main:started') && !has('trial:done') && !has('main:ended')
        ? ([
            ['defend', 'Защитить Льва и порвать приговор'],
            ['condemn', 'Отдать Льва на суд Колокола'],
          ] as [string, string][])
        : []),
      ['rest', 'Отдохнуть и восстановить силы'],
      buy,
    ],
    camp: [['rest', 'Отдохнуть у костра'], buy],
    warden: has('main:started')
      ? [['rumor', 'Узнать о трёх печатях']]
      : [['start', 'Узнать о Колоколе']],
    grove: has('seal:root')
      ? []
      : [
          ['peace', 'Дать клятву защищать рощу'],
          ['fight', 'Вызвать стража на бой'],
        ],
    ruins: has('seal:fire')
      ? []
      : [
          ['pay', 'Выкупить печать · 20 золота'],
          ['steal', 'Украсть · проверка d20'],
          ['fight', 'Сразиться с изгнанником'],
        ],
    shrine: has('seal:tide')
      ? []
      : [
          ['heal', 'Очистить источник · 1 зелье'],
          ['fight', 'Сразиться с духом'],
        ],
    bell: has('main:ended')
      ? []
      : [
          ['seal', 'Навсегда запечатать Колокол'],
          ['release', 'Освободить голоса Пустоты'],
          ['rule', 'Подчинить Колокол своей воле'],
        ],
    manor: has('horror:ended')
      ? []
      : has('horror:box')
        ? [
            ['comfort', 'Вернуть шкатулку и назвать имя'],
            ['burn', 'Сжечь дом и прекратить кошмар'],
          ]
        : [
            ['listen', 'Войти и слушать голос'],
            ['burn', 'Сжечь дом и прекратить кошмар'],
          ],
    graves:
      has('horror:ended') || has('horror:box')
        ? []
        : [['dig', 'Прочитать надгробие и найти шкатулку']],
    docks: has('detective:ended')
      ? []
      : [
          ['inspect', 'Осмотреть следы'],
          ['accuse', 'Обвинить капитана с доказательствами'],
          ['frame', 'Поддержать обвинение лодочника'],
        ],
    archive:
      has('detective:ended') || has('detective:ledger') ? [] : [['read', 'Сопоставить накладные']],
    warehouse:
      has('detective:ended') || has('detective:rescued') ? [] : [['rescue', 'Освободить курьера']],
    cache: has('cache:opened') ? [] : [['open', 'Открыть забытый сундук']],
  };
  return (options[place] ?? [])
    .filter(([id]) => id !== 'inspect' || !has('detective:tracks'))
    .map(([id, label]) => ({ id, label }));
}
export function questJournal(room: WorldRoom) {
  const f = (s: string) => room.flags.includes(s);
  return [
    {
      title: 'Колокол Пустоты',
      genre: 'ОСНОВНАЯ ИСТОРИЯ',
      done: f('main:ended'),
      text: f('main:ended')
        ? f('ending:seal')
          ? 'Колокол запечатан. Отдых теперь даёт одно зелье, если запас иссяк.'
          : f('ending:release')
            ? 'Голоса свободны. Лес теперь дарит по два зелья за сбор трав.'
            : 'Колокол подчинён вам. Зелья стоят 4 золота вместо 8.'
        : !f('main:started')
          ? 'Вейр забывает своих жителей. Найдите Хранительницу к северо-востоку от таверны.'
          : !f('trial:done')
            ? 'Льва судят в таверне за кражу собственного имени. Защитите его или доверьтесь Колоколу.'
            : f('trial:defend')
              ? 'Лев на свободе. У Разлома решите, вернуть ли городу память.'
              : 'Лев исчез. У Разлома можно вернуть забытых или навсегда остановить звон.',
    },
    {
      title: 'Дом без рассвета',
      genre: 'ХОРРОР',
      done: f('horror:ended'),
      text: f('horror:ended')
        ? f('horror:peace')
          ? 'Мира обрела покой. В доме снова наступает рассвет.'
          : 'Дом сгорел. Его тайна навсегда осталась в пепле.'
        : f('horror:box')
          ? 'Верните шкатулку в дом. Имя ребёнка — Мира.'
          : 'Посетите дом на севере. Разгадка голоса спрятана на забытом погосте.',
    },
    {
      title: 'Последнее письмо',
      genre: 'ДЕТЕКТИВ',
      done: f('detective:ended'),
      text: f('detective:ended')
        ? f('detective:justice')
          ? 'Курьер спасён, капитан разоблачён. Лодочник свободен.'
          : 'Лодочник арестован. Капитан заплатил за ваше молчание.'
        : `Соберите улики на пристани и в архиве, спасите курьера на складе. Улики: ${['tracks', 'ledger', 'rescued'].filter((s) => f('detective:' + s)).length}/3.`,
    },
  ];
}

export const buildings = PLACES.filter(
  (p) =>
    p.id.startsWith('lodge') ||
    ['inn', 'manor', 'archive', 'warehouse', 'ruins', 'docks'].includes(p.id),
);
export const cell = (p: Point) => ({ x: Math.round(p.x), y: Math.round(p.y) });
export function inside(p: Point) {
  return buildings.find((b) => Math.abs(p.x - b.x) < 1.43 && p.y > b.y - 2.4 && p.y < b.y + 0.45);
}
export const tactical = (r: WorldRoom, p: Point) =>
  r.enemies.some((e) => Math.hypot(e.x - p.x, e.y - p.y) <= 4.5);
export function clearPath(a: Point, b: Point) {
  for (let i = 1; i <= 10; i++) {
    const x = a.x + ((b.x - a.x) * i) / 10,
      y = a.y + ((b.y - a.y) * i) / 10;
    if (!walkable(Math.round(x), Math.round(y))) return false;
    for (const h of buildings) {
      if (Math.abs(h.x - x) > 2) continue;
      const u = Math.abs(x - h.x),
        v = y - h.y;
      if (
        u < 1.62 &&
        v >= -2.64 &&
        v <= 0.62 &&
        (u >= 1.39 || v <= -2.36 || (v >= 0.36 && u > 0.48))
      )
        return false;
    }
  }
  return true;
}
export const films: Record<string, [string, string, string]> = {
  start: [
    'Суд над эхом',
    'Хранительница • Когда звучит колокол, город забывает одного человека. Сегодня все забыли моего сына.',
    'Его судят в таверне за кражу собственного имени. Успейте до третьего звона.',
  ],
  defend: [
    'Чужое имя',
    'Лев • Мама сама придумала этот обряд. Спросите, чем она заплатила за первый мирный год.',
    'Вы разрываете приговор. Теперь Лев сможет говорить у Разлома.',
  ],
  condemn: [
    'Пустое кресло',
    'Судья • В книге нет его имени. Пусть Колокол решит.',
    'Стул пустеет. Только вы помните лицо Льва. Из Разлома доносится его голос.',
  ],
  listen: [
    'Вторая колыбельная',
    'За дверью кто-то повторяет ваши слова за секунду до вас.',
    'Мира • На погосте лежит моя песня. Не давайте дому допеть её.',
  ],
  comfort: [
    'Утро',
    'Музыка замедляется. В зеркале впервые появляется окно.',
    'Мира • Теперь я могу выйти. Спасибо, что вспомнили.',
  ],
  burn: [
    'Пепел',
    'Вы выходите на улицу. В доме гаснет последний свет.',
    'Из кармана доносится та же колыбельная.',
  ],
  rescue: [
    'Свидетель',
    'Курьер • Капитан подделал мою подпись. Я видел, где он спрятал печать.',
    'На пристани уже собирается толпа. Лодочника ведут на суд.',
  ],
  accuse: [
    'Суд прилива',
    'Капитан снимает перстень. На нём тот же скол, что на накладных.',
    'Лодочник свободен. Курьер сам доставит последнее письмо.',
  ],
  frame: [
    'Цена тишины',
    'Капитан протягивает кошель. Никто не встречает взгляд лодочника.',
    'Утром лодка возвращается к берегу пустой.',
  ],
  seal: [
    'Тишина',
    'Отряд обрывает звон. Город больше не отдаст ни одного имени.',
    'Те, кого уже забыли, навсегда останутся по ту сторону.',
  ],
  release: [
    'Хор',
    'Вы открываете Разлом. Забытые люди выходят из тумана.',
    'Вейр вспоминает и своих близких, и старую вражду.',
  ],
  rule: [
    'Новый суд',
    'Колокол умолкает в ожидании вашего приказа.',
    'Теперь только ваш отряд решает, кого запомнит Вейр.',
  ],
};
export function objective(r: WorldRoom, index: number, hero?: Point) {
  const zone = hero ? regionOf(hero) : 0;
  if (zone) {
    const site = 'site' + zone,
      vista = 'vista' + zone;
    const title = regions[zone].name;
    if (!r.flags.some((f) => f.startsWith(site + ':')))
      return { title, place: PLACES.find((p) => p.id === site)!, text: 'Решите судьбу этого края' };
    if (!r.flags.includes('peace:' + vista) && !r.flags.includes('seal:' + vista))
      return {
        title,
        place: PLACES.find((p) => p.id === vista)!,
        text: 'Выберите подход к стражу',
      };
    const point = stop(zone);
    return {
      title,
      place: { ...point, y: point.y - 1, id: 'coach', name: 'Повозка' },
      text: 'Откройте атлас для поездки',
    };
  }
  const f = (s: string) => r.flags.includes(s);
  const routes = [
    !f('main:started')
      ? ['warden', 'Поговорите с Хранительницей о звоне']
      : !f('trial:done')
        ? ['inn', 'На суде решите судьбу Льва']
        : ['bell', 'Решите, кому принадлежит память Вейра'],
    f('horror:box')
      ? ['manor', 'Верните Мире её песню']
      : f('horror:started')
        ? ['graves', 'Прочтите имя на могиле']
        : ['manor', 'Прислушайтесь у двери дома'],
    !f('detective:tracks')
      ? ['docks', 'Осмотрите следы у воды']
      : !f('detective:ledger')
        ? ['archive', 'Проверьте подпись капитана']
        : !f('detective:rescued')
          ? ['warehouse', 'Освободите свидетеля']
          : ['docks', 'Назовите виновного'],
  ];
  const journal = questJournal(r);
  const i = journal[index]?.done || !journal[index] ? journal.findIndex((q) => !q.done) : index;
  if (i < 0) return null;
  const [id, text] = routes[i];
  return { place: PLACES.find((p) => p.id === id)!, text, title: journal[i].title };
}

export const techniques = {
  warrior: ['Громовой удар', 'Вплотную · 12 урона и оглушение'],
  rogue: ['Шаг тени', 'До 3 м · 10 урона, +5 рядом с союзником'],
  mage: ['Ледяная печать', 'До 4 м · 11 урона и заморозка'],
  warden: ['Цветение', 'До 3 м · 6 урона и лечение союзников на 7'],
};
export type Foe = WorldRoom['enemies'][number];
export const encounter = (r: WorldRoom, p: Point) =>
  r.enemies.find((e) => Math.hypot(e.x - p.x, e.y - p.y) <= 4.5);
export const contenders = (r: WorldRoom, e: Foe) =>
  r.players.filter((a) => Math.hypot(e.x - a.x, e.y - a.y) <= 4.5);
