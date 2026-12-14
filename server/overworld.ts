import { regions, regionOf, stop, stories } from '../src/lib/regions';
import { log, hurt as damageHero, think, improvise } from './director';
import { Router } from 'express';
import { randomInt, randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { Store } from './store';
import {
  PLACES,
  inside,
  contenders,
  encounter,
  techniques,
  cell,
  tactical,
  clearPath,
  films,
  choices,
  distance,
  walkable,
  terrain,
  type WorldRoom,
  type WorldAction,
  type Explorer,
} from '../src/lib/overworld';
const playerSchema = z
  .object({
    name: z.string().trim().min(2).max(30),
    classId: z.enum(['warrior', 'rogue', 'mage', 'warden']),
  })
  .strict();
const actionSchema = z.discriminatedUnion('type', [
  z
    .object({
      type: z.literal('travel'),
      region: z
        .number()
        .int()
        .min(0)
        .max(regions.length - 1),
    })
    .strict(),
  z
    .object({
      type: z.literal('move'),
      dx: z.number().int().min(-1).max(1),
      dy: z.number().int().min(-1).max(1),
    })
    .strict(),
  z
    .object({ type: z.literal('interact'), place: z.string().max(30), choice: z.string().max(30) })
    .strict(),
  z
    .object({
      type: z.literal('walk'),
      dx: z.number().min(-1).max(1),
      dy: z.number().min(-1).max(1),
    })
    .strict(),
  z.object({ type: z.literal('idea'), text: z.string().trim().min(1).max(250) }).strict(),
  z.object({ type: z.enum(['technique', 'guard']), target: z.string().max(60) }).strict(),
  z.object({ type: z.literal('attack'), target: z.string().max(60) }).strict(),
  z
    .object({
      type: z.literal('check'),
      text: z.string().trim().min(1).max(250),
      dc: z.union([z.literal(8), z.literal(12), z.literal(16)]),
    })
    .strict(),
  z
    .object({
      type: z.literal('gear'),
      use: z.enum(['mount', 'stash', 'take', 'smoke', 'buyWeed']),
    })
    .strict(),
  z.object({ type: z.literal('campfire'), mode: z.enum(['build', 'rest', 'pack']) }).strict(),
  z.object({ type: z.literal('forage') }).strict(),
  z.object({ type: z.literal('aid'), target: z.uuid() }).strict(),
  z.object({ type: z.literal('potion') }).strict(),
  z.object({ type: z.literal('chat'), text: z.string().trim().min(1).max(250) }).strict(),
]);
function flag(r: WorldRoom, value: string) {
  if (!r.flags.includes(value)) r.flags.push(value);
}
function reward(r: WorldRoom, gold: number, xp: number) {
  for (const p of r.players) {
    p.gold += gold;
    p.xp += xp;
  }
}
export function worldAction(
  r: WorldRoom,
  p: Explorer,
  action: WorldAction,
  roll = () => randomInt(1, 21),
) {
  const has = (f: string) => r.flags.includes(f);
  const hurt = (amount: number) => damageHero(r, p, amount);
  const fight = encounter(r, p);
  if (action.type === 'travel') {
    const from = regionOf(p),
      to = action.region;
    if (fight || distance(p, stop(from)) > 2)
      throw Error('Для поездки вернитесь к стоянке вне боя.');
    if (!Number.isInteger(to) || !regions[to] || to === from) throw Error('Выберите другой край.');
    Object.assign(p, stop(to));
    p.riding = false;
    log(
      r,
      p.name + ' · ' + regions[from].name + ' → ' + regions[to].name + '. ' + regions[to].summary,
    );
    return;
  }
  const now = Date.now();
  if (action.type === 'idea') {
    improvise(r, p, action.text, roll, now);
    return;
  }
  if (fight && action.type === 'interact' && action.choice !== 'truce')
    throw new Error('Завершите бой или договоритесь о перемирии.');
  if (fight && action.type === 'gear' && action.use === 'mount')
    throw new Error('В бою нельзя сесть в седло.');
  if (action.type === 'gear') {
    switch (action.use) {
      case 'mount':
        if (!p.riding && !(p.stamina ?? 40))
          throw new Error('Отдохните в таверне или лагере, чтобы накормить коня.');
        p.riding = !p.riding;
        break;
      case 'stash':
        if (!p.potions || (p.saddle ?? 0) >= 6) throw new Error('Нет зелий или сумки полны.');
        p.potions--;
        p.saddle = (p.saddle ?? 0) + 1;
        break;
      case 'take':
        if (!p.saddle) throw new Error('Сумки пусты.');
        p.saddle--;
        p.potions++;
        break;
      case 'buyWeed':
        if (
          !PLACES.some((l) => ['inn', 'camp'].includes(l.id) && distance(l, p) <= 2) ||
          p.gold < 5
        )
          throw new Error('Лунная конопля стоит 5 золотых в лагере или таверне.');
        p.gold -= 5;
        p.weed = (p.weed ?? 1) + 1;
        break;
      case 'smoke':
        if (!(p.weed ?? 1) || p.focus)
          throw new Error('Нужна конопля и отсутствие активного эффекта.');
        p.weed = (p.weed ?? 1) - 1;
        p.focus = 3;
        log(r, `${p.name} курит лунную коноплю. Вдохновение +2 на три броска.`);
        break;
    }
    return;
  }
  function inspiration() {
    if (!p.focus) return 0;
    p.focus--;
    return 2;
  }
  if (action.type === 'move' || action.type === 'walk') {
    const grid = action.type === 'move';

    const length = Math.hypot(action.dx, action.dy);
    if (grid ? Math.abs(action.dx) + Math.abs(action.dy) !== 1 : length < 0.001 || length > 1.00001)
      throw new Error('Недопустимое перемещение.');
    const from = grid ? cell(p) : p;
    const next = { x: from.x + action.dx, y: from.y + action.dy };
    if (!clearPath(p, next))
      throw new Error('Путь закрыт. Войдите через дверь или обойдите препятствие.');
    if (p.riding) {
      p.stamina = Math.max(0, (p.stamina ?? 40) - length);
      if (!p.stamina) p.riding = false;
    }
    Object.assign(p, next);
    if (tactical(r, p)) p.riding = false;
    return;
  }
  if (action.type === 'check') {
    const result = roll(),
      boost = inspiration();
    log(
      r,
      `${p.name} — ${action.text} · d20 ${result}${boost ? ' + 2' : ''} против ${action.dc} · ${result + boost >= action.dc ? 'успех' : 'неудача'}`,
    );
    return;
  }
  if (action.type === 'campfire') {
    if (fight) throw new Error('Сначала завершите бой.');
    if (action.mode === 'build') {
      if (r.hearth || !p.timber || inside(p))
        throw new Error('Нужен хворост и свободное место снаружи.');
      p.timber--;
      r.hearth = cell(p);
      log(r, `${p.name} разводит походный костёр. Весь отряд может согреться рядом.`);
    } else {
      if (!r.hearth || distance(r.hearth, p) > 2) throw new Error('Нужно подойти к костру.');
      if (action.mode === 'pack') {
        delete r.hearth;
        log(r, 'Костёр потушен.');
        return;
      }
      for (const h of r.players)
        if (distance(h, r.hearth) <= 2 && !tactical(r, h)) {
          h.hp = h.maxHp;
          h.stamina = 40;
        }
      log(r, 'Путники у костра восстановили силы вместе с лошадьми.');
    }
    return;
  }
  if (action.type === 'forage') {
    const key = `herbs:${cell(p).x},${cell(p).y}`;
    if (terrain(cell(p).x, cell(p).y) !== 'forest' || has(key))
      throw new Error('Ищите свежие травы на другой лесной клетке.');
    flag(r, key);
    p.timber = (p.timber ?? 0) + 1;
    const count = has('ending:release') ? 2 : 1;
    p.potions += count;
    log(r, `${p.name} собирает хворост и лечебные травы и готовит зелья ×${count}.`);
    return;
  }
  if (action.type === 'aid') {
    const ally = r.players.find((a) => a.id === action.target);
    if (!ally || ally === p || distance(ally, p) > 1 || !p.potions)
      throw new Error('Нужно зелье и союзник рядом.');
    p.potions--;
    ally.potions++;
    log(r, `${p.name} передаёт зелье герою ${ally.name}.`);
    return;
  }
  if (action.type === 'chat') {
    log(r, `${p.name}: ${action.text}`);
    return;
  }
  if (action.type === 'potion') {
    if (p.potions < 1) throw new Error('Нет зелий. Их продают в таверне и лагере.');
    if (p.hp === p.maxHp) throw new Error('Здоровье уже восстановлено.');
    p.potions--;
    p.hp = Math.min(p.maxHp, p.hp + 14);
    log(r, `${p.name} выпивает зелье.`);
    return;
  }
  if (action.type === 'attack' || action.type === 'guard' || action.type === 'technique') {
    const e = fight;
    if (!e || e.id !== action.target) throw new Error('Нет цели.');
    const range = Math.hypot(p.x - e.x, p.y - e.y),
      team = contenders(r, e);
    const flank = team.some((a) => a !== p && distance(cell(a), e) <= 1);
    const special = action.type === 'technique';
    let damage = 0,
      stunned = false;
    if (special) {
      if ((p.skillReady ?? 0) > now) throw new Error('Приём восстанавливается.');
      if (range > { mage: 4.5, warden: 3.5, rogue: 3.5, warrior: 1.8 }[p.classId])
        throw new Error('Подойдите ближе.');
      p.skillReady = now + 7500;
      damage = { warrior: 12, mage: 11, rogue: flank ? 15 : 10, warden: 6 }[p.classId];
      stunned = ['warrior', 'mage'].includes(p.classId);
      if (p.classId === 'warden') for (const a of team) a.hp = Math.min(a.maxHp, a.hp + 7);
      log(r, `${p.name} · ${techniques[p.classId][0]} · −${damage} HP`);
    } else if (action.type === 'attack') {
      if ((p.attackReady ?? 0) > now) throw new Error('Дождитесь замаха.');
      if (range > (p.classId === 'mage' ? 4.5 : 1.8))
        throw new Error('Противник вне досягаемости.');
      p.attackReady = now + 850;
      const d20 = roll(),
        bonus = (p.classId === 'warrior' ? 5 : 3) + inspiration() + (flank ? 2 : 0) + (p.edge ?? 0);
      p.edge = 0;
      damage = d20 + bonus >= 11 ? (p.classId === 'mage' ? 9 : 7) + Math.floor(p.xp / 100) : 0;
      log(
        r,
        `${p.name} · d20 ${d20} + ${bonus} против 11 · ${damage ? damage + ' урона' : 'промах'}`,
      );
    } else if (action.type === 'guard') {
      if ((p.guardReady ?? 0) > now) throw new Error('Блок восстанавливается.');
      p.guardUntil = now + 1900;
      p.guardReady = now + 4500;
      log(r, p.name + ' прикрывается на 1,9 секунды.');
      return;
    }
    if (damage && (e.exposed ?? 0) > now) damage += 4;
    e.threat = p.id;
    if (stunned) {
      delete e.tell;
      e.ready = now + 2600;
    }
    e.hp = Math.max(0, e.hp - damage);
    if (!e.hp) {
      r.enemies = r.enemies.filter((a) => a !== e);
      flag(r, 'seal:' + e.id);
      reward(r, 10, 25);
      log(r, `${e.name} побеждён. Отряд получает по 10 золота и 25 опыта.`);
    }
    return;
  }
  if (action.type !== 'interact') throw new Error('Недоступно');
  const place = PLACES.find((s) => s.id === action.place);
  if (!place || distance(p, place) > 2)
    throw new Error('Подойдите ближе к месту (до двух клеток).');
  if (!choices(r, place.id).some((c) => c.id === action.choice))
    throw new Error('Этот выбор уже недоступен.');
  const choice = action.choice;
  const finish = (key: string, text: string, gold = 15, xp = 30) => {
    flag(r, key);
    reward(r, gold, xp);
    log(r, text);
  };
  const region = regionOf(place),
    story = stories[region];
  if (place.id.startsWith('site')) {
    const rescue = choice === '0';
    finish(
      place.id + ':' + choice,
      story.outcomes[Number(choice)] +
        (rescue ? ' Отряд получает зелья.' : ' Отряд получает скидку у торговцев.'),
      rescue ? 5 : 12,
      30,
    );
    for (const h of r.players)
      if (rescue) h.potions++;
      else h.discount = true;
    return;
  }
  if (choice === 'observe') {
    finish(
      'peace:' + place.id,
      'Следопыты обходят логово. Следующая проверка каждого героя получает +3.',
      0,
      20,
    );
    for (const h of r.players) h.edge = 3;
    return;
  }
  const seal = region
    ? place.id
    : ({ grove: 'root', ruins: 'fire', shrine: 'tide' } as Record<string, string>)[place.id];
  if (choice === 'truce') {
    r.enemies = r.enemies.filter((e) => e.id !== seal);
    log(r, `${p.name} объявляет перемирие. Страж восстанавливает силы и снова готов говорить.`);
    return;
  }
  if (seal && r.enemies.some((e) => e.id === seal))
    throw new Error('Страж уже вызван. Победите его или отступите.');
  if (choice === 'fight') {
    for (const h of r.players)
      if (distance(cell(h), place) <= 4) {
        h.riding = false;
      }
    r.enemies.push({
      id: seal,
      ready: now + 650,
      threat: p.id,
      name: region
        ? story.guardian
        : place.id === 'grove'
          ? 'Лесной страж'
          : place.id === 'ruins'
            ? 'Изгнанник'
            : 'Дух прилива',
      x: place.x,
      y: place.y,
      hp: 28 + 10 * (contenders(r, { ...place, hp: 28, maxHp: 28 }).length - 1),
      maxHp: 28 + 10 * (contenders(r, { ...place, hp: 28, maxHp: 28 }).length - 1),
    });
    log(r, `${p.name} выбирает бой у места «${place.name}». Союзники могут помочь.`);
    return;
  }
  switch (place.id.startsWith('lodge') ? 'camp' : place.id) {
    case 'inn':
    case 'camp':
      if (choice === 'defend' || choice === 'condemn') {
        flag(r, 'trial:done');
        flag(r, 'trial:' + choice);
        log(
          r,
          choice === 'defend'
            ? 'Лев свободен. Вы узнали правду о цене мира. Идите к Разлому.'
            : 'Колокол забрал Льва. Его ещё можно вернуть у Разлома.',
        );
        break;
      }
      if (choice === 'rest') {
        p.stamina = 40;
        p.hp = p.maxHp;
        if (has('ending:seal') && !p.potions) p.potions++;
        log(r, `${p.name} отдыхает у огня. Здоровье восстановлено.`);
      } else {
        const price = (has('ending:rule') ? 4 : 8) - (p.discount ? 3 : 0);
        if (p.gold < price) throw new Error(`Нужно ${price} золота.`);
        p.gold -= price;
        p.discount = false;
        p.potions++;
      }
      break;
    case 'warden':
      flag(r, 'main:started');
      log(
        r,
        'Хранительница: «Моего сына Льва судят в таверне. Город забыл его имя. Помогите ему».',
      );
      break;
    case 'grove':
      finish(
        'seal:root',
        `${p.name} приносит клятву роще. Страж добровольно отдаёт печать корней.`,
      );
      break;
    case 'ruins':
      if (choice === 'pay') {
        if (p.gold < 20) throw new Error('Нужно 20 золота.');
        p.gold -= 20;
      } else {
        const d20 = roll(),
          bonus = (p.classId === 'rogue' ? 6 : 2) + inspiration();
        log(r, `${p.name} крадётся: d20 ${d20} + ${bonus} против 13.`);
        if (d20 + bonus < 13) {
          hurt(5);
          log(
            r,
            'Страж замечает движение. Вы отступаете, получив 5 урона; можно попробовать другой путь.',
          );
          break;
        }
      }
      finish('seal:fire', `${p.name} получает печать огня.`, 0);
      break;
    case 'shrine':
      if (!p.potions) throw new Error('Для очищения нужно одно зелье.');
      p.potions--;
      finish('seal:tide', `${p.name} очищает источник. Дух отдаёт печать прилива.`);
      break;
    case 'bell':
      if (!has('trial:done') && !['root', 'fire', 'tide'].every((s) => has(`seal:${s}`)))
        throw new Error('Поговорите с Хранительницей и решите судьбу Льва в таверне.');
      flag(r, 'ending:' + choice);
      finish(
        'main:ended',
        choice === 'seal'
          ? 'Колокол замолкает. Вейр свободен от Пустоты, но голоса навсегда остаются за печатью.'
          : choice === 'release'
            ? 'Голоса возвращаются к звёздам. Магия меняется, и Вейру предстоит научиться жить с ней.'
            : 'Колокол признаёт нового хранителя. Вейр спасён — и теперь зависит от вашей воли.',
        50,
        100,
      );
      break;
    case 'manor':
      if (choice === 'listen') {
        flag(r, 'horror:started');
        log(
          r,
          'За дверью голос шепчет: «Я забыла свою песню. Найдите моё имя там, где спят». Холодные пальцы касаются плеча.',
        );
      } else {
        if (choice === 'comfort') flag(r, 'horror:peace');
        finish(
          'horror:ended',
          choice === 'comfort'
            ? '«Мира», — произносите вы. Шкатулка играет, тень ребёнка улыбается. Впервые за сто лет наступает рассвет.'
            : 'Дом охвачен огнём. Пение стихает, но вы так и не узнали, кого оно звало.',
          20,
          40,
        );
      }
      break;
    case 'graves':
      flag(r, 'horror:box');
      log(
        r,
        'На могиле имя: Мира. Вы находите шкатулку с колыбельной. Отнесите её в Дом без рассвета.',
      );
      break;
    case 'docks':
      if (choice === 'inspect') {
        flag(r, 'detective:tracks');
        log(r, 'След сапога с капитанским гербом ведёт к складу. Лодочник носит мягкие башмаки.');
      } else if (choice === 'accuse') {
        if (!['tracks', 'ledger', 'rescued'].every((s) => has('detective:' + s)))
          throw new Error('Нужны следы, накладные из архива и показания спасённого курьера.');
        flag(r, 'detective:justice');
        finish(
          'detective:ended',
          'Накладные, следы и показания совпали. Капитан арестован за контрабанду, лодочник оправдан.',
          30,
          50,
        );
      } else
        finish(
          'detective:ended',
          'Лодочника уводят под стражей. Капитан молча передаёт кошель. Истина осталась за закрытой дверью.',
          40,
          10,
        );
      break;
    case 'archive':
      flag(r, 'detective:ledger');
      log(r, 'Капитан подписал накладные на груз, которого не было. Копия теперь у отряда.');
      break;
    case 'warehouse':
      flag(r, 'detective:rescued');
      log(
        r,
        'Вы освобождаете курьера. «Капитан запер меня, когда я нашёл поддельные накладные. Я готов свидетельствовать».',
      );
      break;
    case 'cache':
      finish(
        'cache:opened',
        'В сундуке — дорожные монеты и записи прежних искателей. Каждый получает 18 золота.',
        18,
        10,
      );
      break;
  }
}
export function overworldRouter(store: Store) {
  const router = Router();
  store.db
    .exec(`CREATE TABLE IF NOT EXISTS world_rooms(id TEXT PRIMARY KEY,code TEXT UNIQUE NOT NULL,state TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS world_members(room TEXT NOT NULL REFERENCES world_rooms(id),owner TEXT NOT NULL,player TEXT NOT NULL,PRIMARY KEY(room,owner));
    CREATE TABLE IF NOT EXISTS world_history(room TEXT NOT NULL, version INTEGER NOT NULL, category TEXT NOT NULL, entry TEXT NOT NULL, PRIMARY KEY(room,version));
    CREATE TABLE IF NOT EXISTS world_requests(room TEXT NOT NULL,owner TEXT NOT NULL,id TEXT NOT NULL,PRIMARY KEY(room,owner,id));`);
  const read = (id: string): WorldRoom => {
    const row = store.db.prepare('SELECT state FROM world_rooms WHERE id=?').get(id) as
      { state: string } | undefined;
    if (!row) throw new Error('Комната не найдена.');
    return JSON.parse(row.state);
  };
  const member = (id: string, owner: string) => {
    const row = store.db
      .prepare('SELECT player FROM world_members WHERE room=? AND owner=?')
      .get(id, owner) as { player: string } | undefined;
    if (!row) throw new Error('Комната не найдена или недоступна.');
    return row.player;
  };
  const save = (room: WorldRoom) =>
    store.db
      .prepare('UPDATE world_rooms SET state=? WHERE id=?')
      .run(JSON.stringify(room), room.id);
  const addPlayer = (room: WorldRoom, owner: string, input: z.infer<typeof playerSchema>) => {
    const id = randomUUID(),
      hp = input.classId === 'warrior' ? 36 : input.classId === 'warden' ? 32 : 26;
    room.players.push({
      id,
      ...input,
      x: 12,
      y: 24,
      hp,
      maxHp: hp,
      gold: 30,
      potions: 2,
      xp: 0,
      lastSeen: Date.now(),
    });
    store.db.prepare('INSERT INTO world_members VALUES(?,?,?)').run(room.id, owner, id);
    log(room, `${input.name} присоединяется к путешествию.`);
    return id;
  };
  router.get('/', (_req, res) => {
    const rows = store.db
      .prepare(
        'SELECT r.id,r.code,r.state FROM world_rooms r JOIN world_members m ON r.id=m.room WHERE m.owner=?',
      )
      .all(res.locals.owner) as { id: string; code: string; state: string }[];
    res.json(
      rows.map((r) => ({ id: r.id, code: r.code, name: (JSON.parse(r.state) as WorldRoom).name })),
    );
  });
  const listeners = new Map<string, Set<() => void>>();
  function notify(room: string) {
    for (const send of [...(listeners.get(room) ?? [])]) send();
  }
  router.post('/', (req, res) => {
    const input = playerSchema.parse(req.body);
    const r: WorldRoom = {
      id: randomUUID(),
      code: randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase(),
      name: `Мир · ${input.name}`,
      version: 1,
      host: '',
      players: [],
      flags: [],
      enemies: [],
      log: [],
    };
    store.db.exec('BEGIN IMMEDIATE');
    try {
      store.db
        .prepare('INSERT INTO world_rooms VALUES(?,?,?)')
        .run(r.id, r.code, JSON.stringify(r));
      r.host = addPlayer(r, res.locals.owner, input);
      save(r);
      store.db.exec('COMMIT');
    } catch (e) {
      store.db.exec('ROLLBACK');
      throw e;
    }
    res.status(201).json({ ...r, me: r.host });
  });
  const returns = new Map<string, { id: string; player: string; until: number }>();
  router.post('/:id/return-link', (req, res) => {
    const { player } = z.object({ player: z.uuid() }).strict().parse(req.body);
    const r = read(req.params.id);
    if (
      member(r.id, res.locals.owner) !== r.host ||
      player === r.host ||
      !r.players.some((a) => a.id === player)
    )
      throw Error('Только ведущий может пригласить гостя обратно.');
    for (const [key, t] of returns)
      if (t.until < Date.now() || t.player === player) returns.delete(key);
    const key = randomUUID();
    returns.set(key, { id: r.id, player, until: Date.now() + 600000 });
    res.json({ key });
  });
  router.post('/claim', (req, res) => {
    const { key } = z.object({ key: z.uuid() }).strict().parse(req.body);
    const grant = returns.get(key);
    if (!grant || grant.until < Date.now()) throw Error('Ссылка уже использована или истекла.');
    const r = read(grant.id);
    const existing = store.db
      .prepare('SELECT player FROM world_members WHERE room=? AND owner=?')
      .get(r.id, res.locals.owner);
    if (existing && existing.player !== grant.player)
      throw Error('В этом браузере уже есть другой герой.');
    store.db
      .prepare('UPDATE world_members SET owner=? WHERE room=? AND player=?')
      .run(res.locals.owner, r.id, grant.player);
    returns.delete(key);
    notify(r.id);
    res.json({ ...r, me: grant.player });
  });
  router.post('/join', (req, res) => {
    const { code, ...input } = playerSchema
      .extend({
        code: z
          .string()
          .trim()
          .toUpperCase()
          .regex(/^[A-F0-9]{12}$/),
      })
      .parse(req.body);
    store.db.exec('BEGIN IMMEDIATE');
    try {
      const row = store.db.prepare('SELECT id FROM world_rooms WHERE code=?').get(code) as
        { id: string } | undefined;
      if (!row) throw new Error('Комната не найдена. Проверьте код.');
      const r = read(row.id);
      let me: string;
      const existing = store.db
        .prepare('SELECT player FROM world_members WHERE room=? AND owner=?')
        .get(r.id, res.locals.owner) as { player: string } | undefined;
      if (existing) me = existing.player;
      else {
        if (r.players.length >= 6) throw new Error('В комнате уже шесть путешественников.');
        me = addPlayer(r, res.locals.owner, input);
        r.version++;
        save(r);
      }
      store.db.exec('COMMIT');
      notify(r.id);
      res.json({ ...r, me });
    } catch (e) {
      store.db.exec('ROLLBACK');
      throw e;
    }
  });
  // Advance a room only when clients are subscribed. One timer per active encounter.
  const online = new Map<string, Map<string, number>>();
  const clocks = new Map<string, ReturnType<typeof setTimeout>>();
  function subscribe(id: string, me: string, r: WorldRoom) {
    if (!r.enemies.length) return;
    const members = online.get(id) ?? new Map<string, number>();
    members.set(me, Date.now());
    online.set(id, members);
    if (!r.enemies.length || clocks.has(id)) return;
    const tick = () => {
      clocks.delete(id);
      const now = Date.now();
      for (const [player, t] of members) if (now - t > 5500) members.delete(player);
      if (!members.size) {
        online.delete(id);
        return;
      }
      const room = read(id);
      if (!room.enemies.length) {
        online.delete(id);
        return;
      }
      if (think(room, new Set(members.keys()), now)) {
        room.version++;
        save(room);
        notify(id);
      }
      clocks.set(id, setTimeout(tick, 250).unref());
    };
    clocks.set(id, setTimeout(tick, 250).unref());
  }
  router.get('/:id/history', (req, res) => {
    member(req.params.id, res.locals.owner);
    const {
      q = '',
      category = '',
      before = Number.MAX_SAFE_INTEGER,
    } = z
      .object({
        q: z.string().max(80).optional(),
        category: z.enum(['', 'travel', 'interact', 'idea']).optional(),
        before: z.coerce.number().int().positive().optional(),
      })
      .parse(req.query);
    const entries = store.db
      .prepare(
        "SELECT version,category,entry FROM world_history WHERE room=? AND version<? AND (?='' OR category=?) AND instr(entry,?)>0 ORDER BY version DESC LIMIT 51",
      )
      .all(req.params.id, before, category, category, q);
    res.json(entries);
  });
  router.get('/:id', (req, res) => {
    const me = member(req.params.id, res.locals.owner);
    const id = req.params.id;
    const current = read(id);
    subscribe(id, me, current);
    if (String(current.version) !== req.query.after) {
      res.json({ ...current, me });
      return;
    }
    const pending = listeners.get(id) ?? new Set<() => void>();
    if (pending.size >= 20) {
      res.sendStatus(429);
      return;
    }
    listeners.set(id, pending);
    const cleanup = () => {
      clearTimeout(timer);
      pending.delete(send);
      if (!pending.size) listeners.delete(id);
    };
    const send = () => {
      cleanup();
      if (!res.destroyed) {
        const owns = store.db
          .prepare('SELECT 1 FROM world_members WHERE room=? AND owner=? AND player=?')
          .get(id, res.locals.owner, me);
        if (!owns) res.sendStatus(403);
        else res.json({ ...read(id), me });
      }
    };
    const timer = setTimeout(send, 2500);
    pending.add(send);
    res.on('close', cleanup);
  });
  const lastAction = new Map<string, number>();
  router.post('/:id/actions', (req, res) => {
    const { requestId, action } = z
      .object({ requestId: z.uuid(), action: actionSchema })
      .strict()
      .parse(req.body);
    const owner = res.locals.owner as string,
      me = member(req.params.id, owner);
    store.db.exec('BEGIN IMMEDIATE');
    try {
      const r = read(req.params.id);
      if (
        !store.db
          .prepare('SELECT id FROM world_requests WHERE room=? AND owner=? AND id=?')
          .get(r.id, owner, requestId)
      ) {
        if (
          (action.type === 'move' || action.type === 'walk') &&
          Date.now() - (lastAction.get(me) ?? 0) < 90
        ) {
          res.status(429);
          throw new Error('Слишком быстро. Повторите действие.');
        }
        const p = r.players.find((p) => p.id === me)!;
        const target =
          action.type === 'attack' || action.type === 'technique'
            ? r.enemies.find((e) => e.id === action.target)
            : undefined;
        const lastLine = r.log.at(-1)?.id;
        const location =
          action.type === 'interact' ? PLACES.find((h) => h.id === action.place) : undefined;
        const decision =
          action.type === 'interact'
            ? choices(r, action.place).find((c) => c.id === action.choice)?.label
            : '';
        worldAction(r, p, action);
        if (action.type === 'travel' || action.type === 'idea' || action.type === 'interact') {
          const film =
            action.type === 'interact' && Object.hasOwn(films, action.choice)
              ? films[action.choice]
              : [];
          const text = [
            regions[regionOf(p)].name,
            location?.name,
            p.name,
            decision,
            ...film,
            r.log.at(-1)?.id !== lastLine ? r.log.at(-1)?.text : '',
          ]
            .filter(Boolean)
            .join(' · ');
          store.db
            .prepare('INSERT INTO world_history VALUES(?,?,?,?)')
            .run(r.id, r.version + 1, action.type, text);
        }
        if (action.type !== 'walk' && action.type !== 'move') {
          const kind =
            action.type === 'campfire'
              ? action.mode
              : action.type === 'gear'
                ? action.use
                : action.type === 'interact'
                  ? action.choice
                  : action.type;
          p.cue = {
            kind,
            id: requestId,
            target: target ? { x: target.x, y: target.y } : undefined,
          };
          if (action.type === 'interact' && Object.hasOwn(films, kind))
            r.film = { id: requestId, key: kind, actor: p.id, at: Date.now() };
        }
        p.lastSeen = Date.now();
        r.version++;
        save(r);
        store.db.prepare('INSERT INTO world_requests VALUES(?,?,?)').run(r.id, owner, requestId);
        if (action.type === 'move' || action.type === 'walk') lastAction.set(me, Date.now());
      }
      store.db.exec('COMMIT');
      notify(r.id);
      res.json({ ...r, me });
    } catch (e) {
      store.db.exec('ROLLBACK');
      throw e;
    }
  });
  return router;
}
