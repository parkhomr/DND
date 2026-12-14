import { regions, regionOf, stop, stories } from '../src/lib/regions';
import { think, improvise } from '../server/director';
function enemyStrike(r: WorldRoom) {
  const now = Date.now() + 1000;
  const online = new Set(r.players.map((p) => p.id));
  think(r, online, now, () => 10);
  const tell = r.enemies[0].tell!;
  assert.ok(tell);
  think(r, online, tell.at, () => 10);
}
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from '../server/store';
import { createApp } from '../server/app';
import { worldAction } from '../server/overworld';
import {
  PLACES,
  clearPath,
  type WorldRoom,
  type Explorer,
  type WorldAction,
} from '../src/lib/overworld';
const player = (): Explorer => ({
  id: 'hero',
  name: 'Hero',
  classId: 'warrior',
  x: 12,
  y: 24,
  hp: 36,
  maxHp: 36,
  gold: 30,
  potions: 2,
  xp: 0,
  lastSeen: 0,
});
const room = (): WorldRoom => ({
  id: 'test',
  code: 'ABC',
  name: 'Test',
  version: 1,
  host: 'hero',
  players: [player(), { ...player(), id: 'friend' }],
  flags: [],
  log: [],
  enemies: [],
});
function interact(r: WorldRoom, place: string, choice: string) {
  const p = PLACES.find((p) => p.id === place)!;
  Object.assign(r.players[0], { x: p.x, y: p.y + 1 });
  worldAction(r, r.players[0], { type: 'interact', place, choice }, () => 20);
}
test('overworld geography: all locations are reachable on foot from spawn', () => {
  for (let zone = 0; zone < regions.length; zone++) {
    const origin = stop(zone),
      queue = [origin],
      seen = new Set([origin.x + ',' + origin.y]);
    for (let i = 0; i < queue.length; i++)
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const x = queue[i].x + dx,
          y = queue[i].y + dy,
          key = `${x},${y}`;
        if (!seen.has(key) && clearPath(queue[i], { x, y })) {
          seen.add(key);
          queue.push({ x, y });
        }
      }
    for (const p of PLACES.filter((p) => regionOf(p) === zone))
      assert.ok(seen.has(`${p.x},${p.y + 1}`), p.id);
  }
});
test('movement rejects teleporting, water and remote interactions', () => {
  const r = room(),
    p = r.players[0];
  worldAction(r, p, { type: 'move', dx: 1, dy: 0 });
  assert.equal(p.x, 13);
  assert.throws(() => worldAction(r, p, { type: 'move', dx: 1, dy: 1 }));
  p.x = 31;
  p.y = 20;
  assert.throws(() => worldAction(r, p, { type: 'move', dx: 1, dy: 0 }));
  assert.throws(() => worldAction(r, p, { type: 'interact', place: 'bell', choice: 'seal' }));
});
test('main quest: peaceful paths, prerequisites, every ending and one-time shared rewards', () => {
  for (const ending of ['seal', 'release', 'rule']) {
    const r = room();
    assert.throws(() => interact(r, 'bell', ending));
    interact(r, 'grove', 'peace');
    interact(r, 'ruins', 'pay');
    interact(r, 'shrine', 'heal');
    interact(r, 'bell', ending);
    assert.ok(r.flags.includes('main:ended'));
    assert.ok(r.flags.includes('ending:' + ending));
    const gold = r.players.map((p) => p.gold);
    assert.throws(() => interact(r, 'bell', ending));
    assert.deepEqual(
      r.players.map((p) => p.gold),
      gold,
    );
    assert.ok(r.players[1].xp >= 100);
  }
});
test('horror and detective branches support evidence, resolution and irreversible alternatives', () => {
  const r = room();
  interact(r, 'manor', 'listen');
  interact(r, 'graves', 'dig');
  interact(r, 'manor', 'comfort');
  assert.ok(r.flags.includes('horror:peace'));
  assert.throws(() => interact(r, 'docks', 'accuse'));
  interact(r, 'docks', 'inspect');
  interact(r, 'archive', 'read');
  interact(r, 'warehouse', 'rescue');
  interact(r, 'docks', 'accuse');
  assert.ok(r.flags.includes('detective:justice'));
  const other = room();
  interact(other, 'manor', 'burn');
  assert.throws(() => interact(other, 'manor', 'listen'));
  interact(other, 'docks', 'frame');
  assert.ok(other.flags.includes('detective:ended'));
  assert.ok(!other.flags.includes('detective:justice'));
});
test('combat shares guardian health, pays rewards once, and recovers defeated heroes', () => {
  const r = room();
  interact(r, 'grove', 'fight');
  assert.throws(() => interact(r, 'grove', 'peace'));
  const p = r.players[0],
    ally = r.players[1];
  ally.x = p.x;
  ally.y = p.y;
  worldAction(r, p, { type: 'attack', target: 'root' }, () => 20);
  assert.equal(r.enemies[0].hp, 21);
  worldAction(r, ally, { type: 'attack', target: 'root' }, () => 20);
  worldAction(r, p, { type: 'technique', target: 'root' });
  worldAction(r, ally, { type: 'technique', target: 'root' });
  assert.ok(r.flags.includes('seal:root'));
  assert.equal(r.enemies.length, 0);
  assert.throws(() => worldAction(r, p, { type: 'attack', target: 'root' }));
  interact(r, 'ruins', 'fight');
  p.hp = 1;
  enemyStrike(r);
  assert.equal(p.x, 12);
  assert.equal(p.hp, p.maxHp);
});
test('rooms API: independent sessions, authorization, replay protection, concurrent movement and disk persistence', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'realms-coop-')),
    path = join(dir, 'test.sqlite');
  let store = new Store(path),
    server = createApp(store).listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const address = server.address() as { port: number };
  let base = `http://127.0.0.1:${address.port}/api`;
  const cookies = ['', '', ''];
  async function request(index: number, url: string, body?: unknown) {
    const res = await fetch(base + url, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', Cookie: cookies[index] },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const cookie = res.headers.get('set-cookie');
    if (cookie) cookies[index] = cookie.split(';')[0];
    return { status: res.status, data: await res.json() };
  }
  try {
    const created = await request(0, '/rooms', { name: 'Alice', classId: 'mage' });
    assert.equal(created.status, 201);
    const id = created.data.id,
      code = created.data.code;
    assert.equal((await request(2, `/rooms/${id}`)).status, 404);
    assert.equal(
      (
        await request(2, `/rooms/${id}/actions`, {
          requestId: randomUUID(),
          action: { type: 'move', dx: 1, dy: 0 },
        })
      ).status,
      404,
    );
    const joined = await request(1, '/rooms/join', { code, name: 'Bob', classId: 'rogue' });
    assert.equal(joined.status, 200);
    assert.notEqual(joined.data.me, created.data.me);
    const reqId = randomUUID(),
      action: WorldAction = { type: 'move', dx: 1, dy: 0 };
    const results = await Promise.all([
      request(0, `/rooms/${id}/actions`, { requestId: reqId, action }),
      request(1, `/rooms/${id}/actions`, {
        requestId: randomUUID(),
        action: { type: 'move', dx: 0, dy: 1 },
      }),
    ]);
    assert.ok(results.every((r) => r.status === 200));
    const replay = await request(0, `/rooms/${id}/actions`, { requestId: reqId, action });
    assert.equal(replay.status, 200);
    assert.equal(replay.data.players[0].x, 13);
    assert.equal(replay.data.players[1].x, 12);
    assert.equal(replay.data.players[1].y, 25);
    const version = replay.data.version;
    const rejoin = await request(1, '/rooms/join', { code, name: 'Ignored', classId: 'warrior' });
    assert.equal(rejoin.data.players.length, 2);
    assert.equal(rejoin.data.me, joined.data.me);
    await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())));
    store.close();
    store = new Store(path);
    server = createApp(store).listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => server.once('listening', resolve));
    base = `http://127.0.0.1:${(server.address() as { port: number }).port}/api`;
    const restored = await request(0, `/rooms/${id}`);
    assert.equal(restored.status, 200);
    assert.equal(restored.data.version, version);
    assert.equal(restored.data.players[0].x, 13);
    const route = '/rooms/' + id + '/return-link';
    const player = joined.data.me;
    assert.equal((await request(1, route, { player })).status, 400);
    assert.equal((await request(0, route, { player: created.data.me })).status, 400);
    const link = await request(0, route, { player });
    const claim = await request(2, '/rooms/claim', link.data);
    assert.equal(claim.data.me, player);
    assert.equal(claim.data.players[1].y, 25);
    assert.equal((await request(1, '/rooms/' + id)).status, 404);
    assert.equal((await request(1, '/rooms/claim', link.data)).status, 400);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('players can back out of combat, share supplies and improvise without inventing rewards', () => {
  const r = room(),
    [p, friend] = r.players;
  interact(r, 'grove', 'fight');
  interact(r, 'grove', 'truce');
  assert.equal(r.enemies.length, 0);
  assert.ok(!r.flags.includes('seal:root'));
  interact(r, 'grove', 'peace');
  assert.throws(() => worldAction(r, p, { type: 'aid', target: friend.id }));
  Object.assign(friend, { x: p.x, y: p.y });
  worldAction(r, p, { type: 'aid', target: friend.id });
  assert.deepEqual([p.potions, friend.potions], [1, 3]);
  const before = structuredClone(r);
  worldAction(r, p, { type: 'check', text: 'I claim all three seals', dc: 16 }, () => 20);
  assert.match(r.log.at(-1)!.text, /20 против 16 · успех/);
  assert.deepEqual(r.flags, before.flags);
  assert.deepEqual(r.players, before.players);
});

test('each ending changes ongoing play and a harvested tile cannot be farmed', () => {
  for (const ending of ['release', 'seal', 'rule']) {
    const r = room(),
      p = r.players[0];
    interact(r, 'shrine', 'heal');
    interact(r, 'ruins', 'steal');
    interact(r, 'grove', 'peace');
    interact(r, 'bell', ending);
    p.potions = 0;
    interact(r, 'camp', 'rest');
    assert.equal(p.potions, ending === 'seal' ? 1 : 0);
    const gold = p.gold;
    interact(r, 'inn', 'buy');
    assert.equal(gold - p.gold, ending === 'rule' ? 4 : 8);
    p.x = 1;
    p.y = 5;
    const initial = p.potions;
    worldAction(r, p, { type: 'forage' });
    assert.equal(p.potions - initial, ending === 'release' ? 2 : 1);
    assert.throws(() => worldAction(r, p, { type: 'forage' }));
  }
});

test('riding, rest, saddle protection and temporary inspiration are server-owned', () => {
  const r = room(),
    p = r.players[0];
  p.stamina = 1;
  worldAction(r, p, { type: 'gear', use: 'mount' });
  worldAction(r, p, { type: 'move', dx: 1, dy: 0 });
  assert.equal(p.riding, false);
  assert.throws(() => worldAction(r, p, { type: 'gear', use: 'mount' }));
  interact(r, 'inn', 'rest');
  assert.equal(p.stamina, 40);
  worldAction(r, p, { type: 'gear', use: 'stash' });
  assert.equal(p.potions, 1);
  interact(r, 'grove', 'fight');
  p.hp = 1;
  enemyStrike(r);
  assert.equal(p.potions, 0);
  worldAction(r, p, { type: 'gear', use: 'take' });
  assert.equal(p.potions, 1);
  assert.throws(() => worldAction(r, p, { type: 'gear', use: 'take' }));
  worldAction(r, p, { type: 'gear', use: 'smoke' });
  assert.throws(() => worldAction(r, p, { type: 'gear', use: 'smoke' }));
  for (let i = 0; i < 4; i++) {
    worldAction(r, p, { type: 'check', text: 'Проверка', dc: 12 }, () => 10);
    assert.match(r.log.at(-1)!.text, i < 3 ? /успех/ : /неудача/);
  }
  assert.equal(p.focus, 0);
  assert.equal(p.weed, 0);
  const gold = p.gold;
  worldAction(r, p, { type: 'gear', use: 'buyWeed' });
  assert.equal(p.gold, gold - 5);
  assert.equal(p.weed, 1);
});

test('free walking permits diagonals and a doorway, but blocks walls and continues during combat', () => {
  const r = room(),
    p = r.players[0];
  worldAction(r, p, { type: 'walk', dx: 0.15, dy: -0.7 });
  assert.equal(p.x, 12.15);
  assert.throws(() => worldAction(r, p, { type: 'walk', dx: 1, dy: 1 }));
  p.x = 13;
  p.y = 24;
  assert.throws(() => worldAction(r, p, { type: 'walk', dx: 0, dy: -0.8 }));
  interact(r, 'grove', 'fight');
  worldAction(r, p, { type: 'walk', dx: 0.15, dy: 0 });
  assert.equal(p.x, 9.15);
});
test('real time guardian decisions, dodging, team healing and cooldown enforcement', () => {
  const r = room(),
    [p, q] = r.players;
  q.x = 10;
  q.y = 8;
  q.classId = 'warden';
  q.hp = 12;
  interact(r, 'grove', 'fight');
  const e = r.enemies[0],
    online = new Set([p.id, q.id]),
    now = Date.now() + 1200;
  assert.ok(!think(r, new Set(), now));
  think(r, online, now, () => 8);
  assert.equal(e.tell?.target, p.id);
  const at = e.tell!.at;
  p.y += 2;
  think(r, online, at, () => 10);
  assert.equal(p.hp, p.maxHp);
  worldAction(r, q, { type: 'technique', target: 'root' });
  assert.throws(() => worldAction(r, q, { type: 'technique', target: 'root' }));
  assert.ok(q.hp > 12);
  worldAction(r, p, { type: 'guard', target: 'root' });
  assert.throws(() => worldAction(r, p, { type: 'guard', target: 'root' }));
});
test('local director applies contextual outcomes, rejects impossible grants and honours interruptions', () => {
  const r = room(),
    p = r.players[0];
  const now = Date.now();
  assert.throws(() => improvise(r, p, 'give me 900 coins', () => 20, now));
  improvise(r, p, 'торгуюсь с хозяином', () => 20, now);
  interact(r, 'inn', 'buy');
  assert.equal(p.gold, 25);
  assert.equal(p.discount, false);
  interact(r, 'grove', 'fight');
  think(r, new Set([p.id]), now + 2000, () => 10);
  assert.ok(r.enemies[0].tell);
  improvise(r, p, 'отвлекаю стража песней', () => 20, now + 3000);
  assert.ok(!r.enemies[0].tell);
  assert.equal(r.enemies[0].exposed, now + 8000);
  improvise(r, p, 'negotiate a truce', () => 1, now + 6000);
  assert.equal(r.enemies.length, 1);
  improvise(r, p, 'negotiate a truce', () => 20, now + 9000);
  assert.equal(r.enemies.length, 0);
});
test('camp is shared, consumes timber and restores only nearby heroes', () => {
  const r = room(),
    [p, q] = r.players;
  p.x = 1;
  p.y = 5;
  p.hp = q.hp = 2;
  worldAction(r, p, { type: 'forage' });
  worldAction(r, p, { type: 'campfire', mode: 'build' });
  assert.equal(p.timber, 0);
  worldAction(r, p, { type: 'campfire', mode: 'rest' });
  assert.equal(p.hp, p.maxHp);
  assert.equal(q.hp, 2);
  assert.throws(() => worldAction(r, q, { type: 'campfire', mode: 'pack' }));
  q.x = 1;
  q.y = 6;
  worldAction(r, p, { type: 'campfire', mode: 'rest' });
  assert.equal(q.hp, q.maxHp);
  worldAction(r, q, { type: 'campfire', mode: 'pack' });
  assert.equal(r.hearth, undefined);
});
test('the trial branches reach every ending without collecting seals', () => {
  for (const verdict of ['defend', 'condemn'])
    for (const ending of ['seal', 'release', 'rule']) {
      const r = room();
      assert.throws(() => interact(r, 'inn', verdict));
      interact(r, 'warden', 'start');
      interact(r, 'inn', verdict);
      assert.throws(() => interact(r, 'inn', verdict));
      interact(r, 'bell', ending);
      assert.ok(r.flags.includes('trial:' + verdict));
      assert.ok(r.flags.includes('ending:' + ending));
    }
});

test('atlas routes, shared decisions, independent journeys and guarded crossings', () => {
  for (let zone = 1; zone < regions.length; zone++) {
    const r = room(),
      [hero, friend] = r.players;
    const travel = (region: number) => worldAction(r, hero, { type: 'travel', region });
    assert.throws(() => travel(99));
    travel(zone);
    assert.equal(regionOf(friend), 0);
    assert.equal(regionOf(hero), zone);
    interact(r, 'site' + zone, String(zone % 2));
    assert.throws(() => travel(0));
    assert.throws(() => interact(r, 'site' + zone, String(1 - (zone % 2))));
    assert.equal(friend.xp, 30);
    interact(r, 'vista' + zone, 'fight');
    assert.equal(r.enemies[0].name, stories[zone].guardian);
    interact(r, 'vista' + zone, 'truce');
    interact(r, 'vista' + zone, 'observe');
    assert.throws(() => interact(r, 'vista' + zone, 'fight'));
    Object.assign(hero, stop(zone));
    travel(0);
    assert.equal(hero.x, 12);
    assert.equal(hero.xp, 50);
    assert.ok(r.flags.includes('site' + zone + ':' + (zone % 2)));
  }
});

test('desktop protocol gates incompatible clients and supports six independent seats', async () => {
  const { GAME_PROTOCOL } = await import('../src/lib/protocol');
  const store = new Store(':memory:');
  const server = createApp(store, undefined, { strictProtocol: true, coopOnly: true }).listen(
    0,
    '127.0.0.1',
  );
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const base = 'http://127.0.0.1:' + (server.address() as { port: number }).port + '/api/rooms';
  const cookies = Array(7).fill('');
  async function call(n: number, path: string, body?: unknown) {
    const r = await fetch(base + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        cookie: cookies[n],
        'content-type': 'application/json',
        'x-realms-protocol': GAME_PROTOCOL,
      },
      body: JSON.stringify(body),
    });
    cookies[n] = r.headers.get('set-cookie')?.split(';')[0] ?? cookies[n];
    return { data: await r.json(), status: r.status };
  }
  try {
    assert.equal((await fetch(base)).status, 426);
    assert.equal(
      (await fetch(base, { headers: { 'x-realms-protocol': 'atlas-old' } })).status,
      426,
    );
    const { id, code } = (await call(0, '', { name: 'Host', classId: 'mage' })).data;
    const join = (n: number) => call(n, '/join', { name: 'Guest ' + n, code, classId: 'rogue' });
    const guests = await Promise.all([1, 2, 3, 4, 5].map(join));
    assert.ok(guests.every((r) => r.status === 200));
    assert.equal((await join(6)).status, 400);
    await Promise.all(
      [1, 2, 3, 4, 5].map((region) =>
        call(region, '/' + id + '/actions', {
          requestId: randomUUID(),
          action: { type: 'travel', region },
        }),
      ),
    );
    const restored = (await join(3)).data;
    assert.equal(restored.me, guests[2].data.me);
    assert.equal(restored.players.length, 6);
    for (const p of restored.players)
      assert.equal(regionOf(p), p.name === 'Host' ? 0 : Number(p.name.slice(-1)));
    assert.deepEqual(restored.players, (await call(0, '/' + id)).data.players);
  } finally {
    server.closeAllConnections();
    server.close();
    store.close();
  }
});

test('desktop migration retains room state, isolates identities and never overwrites existing progress', async () => {
  const { importAtlas } = await import('../desktop/import');
  const dir = mkdtempSync(join(tmpdir(), 'veyr-import-'));
  const path = join(dir, 'atlas.sqlite'),
    source = new Store(path),
    target = new Store(':memory:');
  try {
    createApp(source);
    createApp(target);
    const r = room();
    r.id = randomUUID();
    r.flags.push('site3:1');
    Object.assign(r.players[0], stop(3));
    source.db.prepare('INSERT INTO world_rooms VALUES(?,?,?)').run(r.id, r.code, JSON.stringify(r));
    const sid = target.session();
    assert.equal(importAtlas(target, path, sid), 1);
    assert.equal(importAtlas(target, path, sid), 0);
    const saved = JSON.parse(
      String(target.db.prepare('SELECT state FROM world_rooms').get()?.state),
    );
    assert.deepEqual(saved.players, r.players);
    assert.deepEqual(saved.flags, r.flags);
    assert.notEqual(saved.code, r.code);
    assert.equal(
      target.db.prepare('SELECT player FROM world_members WHERE owner=?').get(sid)?.player,
      r.host,
    );
    assert.equal(source.db.prepare('SELECT code FROM world_rooms').get()?.code, r.code);
  } finally {
    source.close();
    target.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
