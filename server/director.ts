import { stop, regionOf } from '../src/lib/regions';
import { randomInt, randomUUID } from 'node:crypto';
import {
  PLACES,
  cell,
  terrain,
  contenders,
  encounter,
  objective,
  type WorldRoom,
  type Explorer,
  type Point,
} from '../src/lib/overworld';

const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export function log(r: WorldRoom, text: string) {
  r.log.push({ id: randomUUID(), text });
  r.log = r.log.slice(-60);
}
export function hurt(r: WorldRoom, p: Explorer, amount: number) {
  p.hp = Math.max(0, p.hp - amount);
  if (p.hp) return;
  p.hp = p.maxHp;
  p.riding = false;
  p.potions = Math.max(0, p.potions - 1);
  Object.assign(p, stop(regionOf(p)));
  p.gold = Math.max(0, p.gold - 5);
  log(
    r,
    `${p.name} теряет сознание. На стоянке героя приводят в чувство. Потеряно до 5 монет и одно незащищённое зелье, если оно было.`,
  );
}

// Score the next tell from positions, previous behaviour and the guardian's temperament.
// Only connected players can draw aggro. Never simulate a backlog after an idle period.
export function think(
  room: WorldRoom,
  online: Set<string>,
  now = Date.now(),
  roll = () => randomInt(1, 21),
) {
  let changed = false;
  for (const e of room.enemies) {
    if ((e.ready ?? 0) > now) continue;
    const party = contenders(room, e).filter((h) => online.has(h.id));
    if (!party.length) {
      if (e.tell) {
        delete e.tell;
        changed = true;
      }
      continue;
    }
    const tell = e.tell;
    if (tell) {
      if (tell.at > now) continue;
      if (now - tell.at < 3500) {
        const hit = party.filter((h) => gap(h, tell) < tell.radius);
        if (!hit.length) log(room, e.name + ' промахивается. Вы ушли из зоны удара.');
        for (const h of hit) {
          const blocked = (h.guardUntil ?? 0) > now;
          const damage = blocked ? 0 : ((roll() - 1) % 4) + tell.power;
          log(
            room,
            blocked
              ? `${h.name} отражает удар · страж открыт для атаки.`
              : `${e.name} → ${h.name} · −${damage} HP`,
          );
          if (blocked) e.exposed = now + 3400;
          else hurt(room, h, damage);
        }
        e.impact = { x: tell.x, y: tell.y, at: now };
      }
      delete e.tell;
      e.ready = now + 1250;
      changed = true;
      continue;
    }
    const score = (h: Explorer) =>
      (e.threat === h.id ? 5 : 0) +
      (h.hp / h.maxHp < 0.45 ? 3 : 0) +
      (h.guardUntil && h.guardUntil > now ? -5 : 0) +
      roll() * 0.22 -
      gap(e, h);
    const target = party
      .map((h) => ({ h, score: score(h) }))
      .sort((a, b) => b.score - a.score)[0].h;
    const cluster = party.filter((h) => gap(target, h) < 1.7).length;
    const area = cluster >= 2 || e.id === 'fire' || (e.hp < e.maxHp / 2 && roll() > 10);
    const heavy = !area && gap(target, e) < 1.7 && roll() > 8;
    e.tell = {
      x: target.x,
      y: target.y,
      at: now + (area ? 2600 : heavy ? 2200 : 1750),
      radius: area ? 1.9 : heavy ? 1.25 : 1,
      power: heavy ? 6 : area ? 3 : 2,
      title: area
        ? 'Волна пепла'
        : heavy
          ? 'Сокрушение'
          : e.id === 'tide'
            ? 'Водоворот'
            : 'Колючие корни',
      target: target.id,
    };
    delete e.threat;
    changed = true;
  }
  return changed;
}
const intents = {
  distract: /отвле|обман|хитр|приман|заман|иллюз|distract|trick|lure|deceiv/,
  talk: /убеж|убед|перегов|уговор|поговор|мирно|договор|торг|угрож|persuad|negotia|bargain|talk/,
  scout:
    /ищу|след|осмотр|развед|провер|изуч|исслед|внимат|подслуш|inspect|scout|investig|search|listen/,
  sneak: /скры|крадус|подкра|спряч|пряч|тихо|stealth|hide|sneak/,
  rally: /песн|играю|танц|шут|пою|вдохнов|музык|sing|play|inspire|dance|joke/,
  aid: /леч|помо|перевяз|исцел|heal|bandag|assist/,
  provoke: /провоц|дразн|вызов|на себя|крич|taunt|challenge|shout/,
};
type Goal = keyof typeof intents;
export function improvise(
  r: WorldRoom,
  p: Explorer,
  text: string,
  roll: () => number,
  now = Date.now(),
) {
  const e = encounter(r, p),
    t = cell(p);
  const local = PLACES.find((l) => gap(l, p) <= 2);
  const allies = r.players.filter((h) => gap(h, p) <= 3);
  const patient = allies.slice().sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
  const forest = terrain(t.x, t.y) === 'forest';
  const raw = text.toLowerCase().replaceAll('ё', 'е');
  const matches = (Object.keys(intents) as Goal[]).filter((k) => intents[k].test(raw));
  const goal = matches.find((k) => e && ['distract', 'provoke', 'sneak'].includes(k)) ?? matches[0];
  if (!goal)
    throw Error(
      'Попробуйте описать разведку, отвлечение, уговоры, скрытность, помощь, выступление или провокацию.',
    );
  if (goal === 'aid' && (!p.potions || patient.hp === patient.maxHp))
    throw Error('Нужны зелье и раненый герой рядом.');
  if ((goal === 'provoke' || goal === 'distract') && !e && !local)
    throw Error('Здесь некого отвлечь. Подойдите к месту или стражу.');
  if ((p.thinkUntil ?? 0) > now) throw Error('Подождите пару секунд перед следующей попыткой.');
  const affinity = {
    warrior: ['provoke', 'rally'],
    mage: ['scout', 'distract'],
    rogue: ['sneak', 'distract'],
    warden: ['aid', 'talk'],
  }[p.classId];
  const repeat = p.lastIdea === goal;
  const dc =
    (e ? 13 : 10) + (repeat ? 3 : 0) + (goal === 'talk' && e && e.hp > e.maxHp / 2 ? 2 : 0);
  const bonus =
    (affinity.includes(goal) ? 4 : 1) +
    (forest && goal === 'sneak' ? 3 : 0) +
    (allies.length > 1 ? 1 : 0) +
    (p.focus ? 2 : 0) +
    (p.edge ?? 0);
  const d = roll(),
    success = d === 20 || (d !== 1 && d + bonus >= dc);
  if (p.focus) p.focus--;
  p.edge = 0;
  p.thinkUntil = now + 2400;
  p.lastIdea = goal;
  let outcome = '';
  if (goal === 'aid') p.potions--;
  if (!success) {
    if (e) {
      e.threat = p.id;
      outcome = 'Страж заметил вас и готовит ответ.';
    } else {
      p.gold = Math.max(0, p.gold - 1);
      outcome = 'Упущен момент. Расходы до 1 монеты. Смените подход.';
    }
  } else if (goal === 'aid') {
    patient.hp = Math.min(patient.maxHp, patient.hp + 18);
    outcome = patient.name + ' получает помощь, до +18 HP.';
  } else if (e && goal === 'talk') {
    r.enemies = r.enemies.filter((a) => a !== e);
    outcome = 'Страж принимает перемирие. Можно решить спор мирно.';
  } else if (e && goal === 'provoke') {
    e.threat = p.id;
    p.guardUntil = now + 4800;
    outcome = 'Вы прикрываете друзей и принимаете следующую атаку на себя.';
  } else if (e && (goal === 'distract' || goal === 'sneak')) {
    delete e.tell;
    e.ready = now + 3500;
    e.exposed = now + 5000;
    outcome = 'Атака сорвана. У отряда есть 5 секунд на усиленный удар.';
  } else if (goal === 'rally') {
    for (const h of allies) h.edge = 3;
    outcome = 'У ближайших героев +3 к следующей проверке или атаке.';
  } else if (
    goal === 'talk' &&
    (['inn', 'camp'].includes(local?.id ?? '') || local?.id.startsWith('lodge'))
  ) {
    p.discount = true;
    outcome = 'Хозяин уступил. Следующее зелье дешевле на 3 монеты.';
  } else {
    p.edge = 3;
    const next = objective(r, 0, p);
    outcome =
      (next ? next.text + ' · ' + next.place.name + '. ' : 'Путь свободен. ') +
      '+3 к следующей проверке или атаке.';
  }
  log(r, `${p.name} — ${text} · d20 ${d} + ${bonus} против ${dc} · ${outcome}`);
}
