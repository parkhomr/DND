import type { Place, Point } from './overworld';

// Separate coordinate ranges keep proximity, saves and combat local without migrating old rooms.
export const STRIDE = 80;
export const regionOf = (p: Point) => Math.floor(p.x / STRIDE);
export const regions = [
  {
    name: 'Пограничье Вейра',
    weather: 'Золотой час',
    sky: 0xf7d6ad,
    land: 0x839855,
    road: 0xc29665,
    rock: 0x777a74,
    water: 0x439fa6,
    accent: 0xefc683,
    summary: 'Дороги от таверны ведут к Хранительнице и Разлому.',
  },
  {
    name: 'Хребет Белых Перьев',
    weather: 'Метель',
    sky: 0xbdd4ec,
    land: 0xd7e5ef,
    road: 0x9eaeba,
    rock: 0x657082,
    water: 0x5099bf,
    accent: 0xcff8ff,
    summary: 'По заснеженному перевалу спускается последний караван.',
  },
  {
    name: 'Топи Чёрной Ивы',
    weather: 'Морось',
    sky: 0x859e94,
    land: 0x535f39,
    road: 0x92775b,
    rock: 0x474f41,
    water: 0x315750,
    accent: 0x9cffa5,
    summary: 'Среди проток блуждают огни пропавших лодок.',
  },
  {
    name: 'Пепельная кальдера',
    weather: 'Пеплопад',
    sky: 0xba7060,
    land: 0x493639,
    road: 0x80524a,
    rock: 0x362831,
    water: 0xff5521,
    accent: 0xffb34a,
    summary: 'Лава подступает к кузнице, где работают должники.',
  },
  {
    name: 'Зеркальная глубь',
    weather: 'Свет спор',
    sky: 0x242344,
    land: 0x35345b,
    road: 0x584574,
    rock: 0x252035,
    water: 0x22758e,
    accent: 0x76faff,
    summary: 'Под сводами пещеры вырос лес из поющих кристаллов.',
  },
  {
    name: 'Соляные дюны',
    weather: 'Суховей',
    sky: 0xffd7a4,
    land: 0xe5b779,
    road: 0xb88351,
    rock: 0xaa603e,
    water: 0x37afaa,
    accent: 0xffe197,
    summary: 'Караваны делят воду в тени старого акведука.',
  },
  {
    name: 'Берег Буревестника',
    weather: 'Морской бриз',
    sky: 0x9acde2,
    land: 0xb3b875,
    road: 0xe4cc94,
    rock: 0x717b81,
    water: 0x20769a,
    accent: 0xffedba,
    summary: 'У маяка на скалах зажигают ложные огни.',
  },
  {
    name: 'Янтарная чаща',
    weather: 'Листопад',
    sky: 0xf4bd7e,
    land: 0x99743a,
    road: 0xc19a65,
    rock: 0x615549,
    water: 0x407683,
    accent: 0xffad37,
    summary: 'Лесорубы дошли до последнего дерева старой границы.',
  },
  {
    name: 'Сады лунной пыли',
    weather: 'Ночная дымка',
    sky: 0x393660,
    land: 0x514169,
    road: 0x796490,
    rock: 0x352f55,
    water: 0x383b8c,
    accent: 0xf2a4ff,
    summary: 'Цветы хранят сны людей, которые не могут проснуться.',
  },
];

type Story = {
  lodge: string;
  vista: string;
  site: string;
  question: string;
  answers: [string, string];
  outcomes: [string, string];
  guardian: string;
  locations: [number, number, number, number];
};
export const stories: Record<number, Story> = {
  1: {
    lodge: 'Дом проводника',
    vista: 'Ледяной орган',
    site: 'Лавинный колокол',
    question:
      'Проводница слышит треск снега. Если ударить в колокол, караван успеет свернуть, но шум погубит мост.',
    answers: ['Предупредить караван', 'Сохранить мост и открыть укрытие'],
    outcomes: [
      'Караван спасён. Вниз теперь спускаются по верёвкам.',
      'Путники зимуют в убежище. Посёлок остаётся на связи.',
    ],
    guardian: 'Снежный барс',
    locations: [15, 10, 47, 26],
  },
  2: {
    lodge: 'Изба бакенщика',
    vista: 'Корни утопленников',
    site: 'Лодка без вёсел',
    question:
      'Из тумана зовёт родной голос. Перевозчик просит не отвечать, пока не станет видно берега.',
    answers: ['Окликнуть голос', 'Загасить фонарь'],
    outcomes: [
      'Голос выводит заблудившихся детей к пристани. Перевозчик исчезает.',
      'На рассвете лодка пуста. В руках перевозчика — ваша детская игрушка.',
    ],
    guardian: 'Болотная тень',
    locations: [50, 11, 16, 29],
  },
  3: {
    lodge: 'Дом плавильщиков',
    vista: 'Застывший водопад',
    site: 'Сердце печи',
    question: 'Открытая заслонка спасёт посёлок, но расплавит архив долгов. Староста держит ключ.',
    answers: ['Открыть заслонку', 'Вывести людей и спасти архив'],
    outcomes: [
      'Пламя стихло. Должники выходят на свободу.',
      'Жители покидают дома. В архиве находят подпись подкупленного судьи.',
    ],
    guardian: 'Пепельный великан',
    locations: [41, 9, 13, 25],
  },
  4: {
    lodge: 'Грот картографа',
    vista: 'Сад стеклянных грибов',
    site: 'Хор осколков',
    question:
      'Каждый кристалл поёт голосом шахтёра. Разрушить хор или позволить семьям ещё раз услышать близких?',
    answers: ['Освободить голоса', 'Сохранить хор'],
    outcomes: [
      'Камень умолкает. Из расщелины вылетает стая светляков.',
      'Семьи проводят здесь первую ночь памяти.',
    ],
    guardian: 'Хрустальный близнец',
    locations: [19, 16, 48, 29],
  },
  5: {
    lodge: 'Караван-сарай',
    vista: 'Разбитый акведук',
    site: 'Суд у колодца',
    question:
      'Воды хватит всем, если следующий караван не пройдёт. Купцы готовы выкупить источник.',
    answers: ['Отдать воду кочевникам', 'Заключить договор с купцами'],
    outcomes: [
      'Старейшины открывают забытые цистерны для всех путников.',
      'Купцы чинят водовод. За каждый кувшин теперь платят.',
    ],
    guardian: 'Песчаный ифрит',
    locations: [46, 15, 21, 32],
  },
  6: {
    lodge: 'Дом смотрителя',
    vista: 'Рёбра разбитого судна',
    site: 'Маяк контрабандистов',
    question:
      'На рифы идёт тюремная галера. Ложный огонь ведёт к бухте беглецов, настоящий выдаст их страже.',
    answers: ['Указать безопасный фарватер', 'Послать шлюпку за пленниками'],
    outcomes: [
      'Галера проходит рифы. Смотритель прячет беглецов в подвале.',
      'Пленники сходят на берег до прибытия стражи.',
    ],
    guardian: 'Смотритель глубин',
    locations: [26, 10, 12, 27],
  },
  7: {
    lodge: 'Зимовье лесничего',
    vista: 'Арка из рогов',
    site: 'Дуб двух княжеств',
    question:
      'Под корнями лежит пограничный камень. Его находка вернёт лес деревне и разожжёт старый спор.',
    answers: ['Показать камень жителям', 'Позвать обе стороны к дубу'],
    outcomes: [
      'Деревня возвращает лес. Дружины отступают за реку.',
      'Вместо границы на камне высекли правила общих угодий.',
    ],
    guardian: 'Янтарный олень',
    locations: [12, 14, 51, 32],
  },
  8: {
    lodge: 'Павильон сновидцев',
    vista: 'Лунные часы',
    site: 'Спящая обсерватория',
    question: 'Садовница просит разбудить город. Во сне её дочь ещё жива.',
    answers: ['Повернуть часы к рассвету', 'Оставить один сон садовнице'],
    outcomes: [
      'Город просыпается. Садовница сажает первую яблоню.',
      'С площади слышен смех. Садовница остаётся среди цветов.',
    ],
    guardian: 'Пожиратель снов',
    locations: [45, 12, 14, 30],
  },
};
export function stop(i: number): Point {
  return i ? { x: i * STRIDE + 32, y: 33 } : { x: 12, y: 24 };
}
export const outposts: Place[] = regions.flatMap((region, i) => {
  if (!i) return [];
  const story = stories[i],
    [x, y, v, w] = story.locations;
  const place = (
    role: string,
    name: string,
    px: number,
    py: number,
    icon: string,
    description: string,
  ): Place => ({ id: role + i, name, x: i * STRIDE + px, y: py, kind: 'wild', icon, description });
  return [
    place(
      'lodge',
      story.lodge,
      28,
      32,
      '⌂',
      region.summary + ' Здесь можно отдохнуть и продолжить путь.',
    ),
    place('site', story.site, x, y, '✦', story.question),
    place(
      'vista',
      story.vista,
      v,
      w,
      '◇',
      'Здесь обитает ' + story.guardian + '. Можно изучить тропы или бросить вызов стражу.',
    ),
  ];
});
export type TileKind = 'road' | 'grass' | 'forest' | 'rock' | 'water';
const maps: TileKind[][] = [];
export function regionalTerrain(i: number, x: number, y: number): TileKind {
  if (!regions[i] || x < 1 || x >= 63 || y < 1 || y >= 43) return 'rock';
  const map = (maps[i] ??= []);
  const tile = y * 64 + x;
  if (map[tile]) return map[tile];
  const {
    locations: [a, b, c, d],
  } = stories[i];
  const wave = Math.sin(x * 0.34 + i) * 2 + Math.cos(y * 0.49) * 2;
  const noise = Math.sin(x * 78.23 + y * 44.82 + i * 13.2) * 47433;
  const n = noise - Math.floor(noise);
  const channel = (u: number, v: number, w: number) => Math.abs(u - v) < w;
  const radius = Math.hypot(x - 31, y - 21);
  let kind: TileKind = 'grass';
  switch (i) {
    case 1:
      kind = channel(x, 28 + wave, 2)
        ? 'water'
        : Math.sin(x * 0.39 + y * 0.18) + Math.cos(y * 0.27) > 0.97
          ? 'rock'
          : n < 0.17
            ? 'forest'
            : 'grass';
      break;
    case 2:
      kind =
        Math.sin(x * 0.41) + Math.cos(y * 0.59) + wave * 0.25 > 0.43
          ? 'water'
          : n < 0.22
            ? 'forest'
            : 'grass';
      break;
    case 3:
      kind =
        channel(radius, 11 + wave * 0.5, 1.5) || radius < 5 ? 'water' : n < 0.15 ? 'rock' : 'grass';
      break;
    case 4:
      kind =
        Math.sin(x * 0.35) + Math.cos(y * 0.38) > 0.96
          ? 'rock'
          : channel(y, 19 + wave, 1.7)
            ? 'water'
            : n < 0.21
              ? 'forest'
              : 'grass';
      break;
    case 5:
      kind =
        Math.hypot(x - 37, y - 17) < 5 + wave * 0.4
          ? 'water'
          : channel(x + wave, y * 0.66 + 6, 1.4)
            ? 'rock'
            : n < 0.025
              ? 'forest'
              : 'grass';
      break;
    case 6:
      kind =
        x > 39 + wave || y < 5 + wave
          ? 'water'
          : x > 34 + wave && n < 0.45
            ? 'rock'
            : n < 0.06
              ? 'forest'
              : 'grass';
      break;
    case 7:
      kind = channel(y, 17 + wave + x * 0.14, 1.35) ? 'water' : n < 0.42 ? 'forest' : 'grass';
      break;
    case 8:
      kind = channel(radius, 14 + wave, 1.15)
        ? 'water'
        : n < 0.22
          ? 'forest'
          : n > 0.97
            ? 'rock'
            : 'grass';
  }
  // Wind the two trails from the coach stop to the landmarks, with continuous crossings.
  for (const [tx, ty] of [
    [a, b],
    [c, d],
  ]) {
    const f = Math.max(0, Math.min(1, (y - 33) / (ty - 33)));
    const u = 32 + (tx - 32) * f + Math.sin(f * Math.PI * 2) * 2;
    const prev = Math.max(0, Math.min(1, (y - 32) / (ty - 33)));
    const v = 32 + (tx - 32) * prev + Math.sin(prev * Math.PI * 2) * 2;
    if (
      (y >= ty && y <= 33 && x >= Math.min(u, v) - 0.85 && x <= Math.max(u, v) + 0.85) ||
      Math.hypot(x - tx, y - ty) < 2.8
    )
      kind = 'road';
  }
  if (x >= 26 && x <= 36 && y >= 29 && y <= 35) kind = 'road';
  return (map[tile] = kind);
}
