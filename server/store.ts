import { ensureLiving } from './living-world';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, resolve as pathResolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { Campaign, PublicCampaign } from '../src/lib/types';
export class Store {
  db: DatabaseSync;
  constructor(path: string) {
    if (path !== ':memory:') mkdirSync(dirname(pathResolve(path)), { recursive: true });
    this.db = new DatabaseSync(path);
    const old = this.db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='campaigns'")
      .get();
    const migrated = this.db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='living_migrations'")
      .get();
    if (path !== ':memory:' && old && !migrated) {
      const backup = pathResolve(path) + '.v1-backup-' + Date.now() + '.sqlite';
      this.db.prepare('VACUUM INTO ?').run(backup);
    }
    this.db
      .exec(`CREATE TABLE IF NOT EXISTS living_migrations(version INTEGER PRIMARY KEY,created_at TEXT NOT NULL);
      INSERT OR IGNORE INTO living_migrations VALUES(2,datetime('now'));
      CREATE TABLE IF NOT EXISTS ai_usage(owner TEXT NOT NULL,campaign TEXT NOT NULL,calls INTEGER NOT NULL DEFAULT 0,input_tokens INTEGER NOT NULL DEFAULT 0,output_tokens INTEGER NOT NULL DEFAULT 0,usd REAL,PRIMARY KEY(owner,campaign));`);
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY,created_at TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS campaigns(id TEXT PRIMARY KEY,owner TEXT NOT NULL REFERENCES sessions(id),state TEXT NOT NULL,updated_at TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS saves(id TEXT PRIMARY KEY,campaign TEXT NOT NULL REFERENCES campaigns(id),owner TEXT NOT NULL,name TEXT NOT NULL,state TEXT NOT NULL,created_at TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS requests(id TEXT NOT NULL,campaign TEXT NOT NULL REFERENCES campaigns(id),PRIMARY KEY(id,campaign));`);
  }
  session(id?: string) {
    if (
      id &&
      /^[a-f0-9-]{36}$/.test(id) &&
      this.db.prepare('SELECT id FROM sessions WHERE id=?').get(id)
    )
      return id;
    const fresh = randomUUID();
    this.db.prepare('INSERT INTO sessions VALUES (?,?)').run(fresh, new Date().toISOString());
    return fresh;
  }
  list(owner: string) {
    return (
      this.db
        .prepare('SELECT state FROM campaigns WHERE owner=? ORDER BY updated_at DESC')
        .all(owner) as { state: string }[]
    ).map((r) => {
      const c = JSON.parse(r.state) as Campaign;
      return {
        id: c.id,
        name: c.hero.name,
        classId: c.hero.classId,
        level: c.hero.level,
        location: c.world.location,
        portrait: c.hero.portrait,
        updatedAt: c.updatedAt,
      };
    });
  }
  create(owner: string, c: Campaign) {
    this.db
      .prepare('INSERT INTO campaigns VALUES (?,?,?,?)')
      .run(c.id, owner, JSON.stringify(c), c.updatedAt);
  }
  get(owner: string, id: string) {
    const r = this.db
      .prepare('SELECT state FROM campaigns WHERE id=? AND owner=?')
      .get(id, owner) as { state: string } | undefined;
    if (!r) throw new Error('Кампания не найдена или недоступна.');
    const c = JSON.parse(r.state) as Campaign;
    ensureLiving(c);
    return c;
  }
  transaction(
    owner: string,
    id: string,
    version: number,
    requestId: string,
    mutate: (c: Campaign) => void,
  ) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const c = this.get(owner, id);
      if (this.db.prepare('SELECT id FROM requests WHERE id=? AND campaign=?').get(requestId, id)) {
        this.db.exec('COMMIT');
        return c;
      }
      if (c.version !== version)
        throw new Error('Мир уже изменился. Обновите состояние и повторите действие.');
      mutate(c);
      assertState(c);
      c.version++;
      c.updatedAt = new Date().toISOString();
      this.db
        .prepare('UPDATE campaigns SET state=?,updated_at=? WHERE id=? AND owner=?')
        .run(JSON.stringify(c), c.updatedAt, id, owner);
      this.db.prepare('INSERT INTO requests VALUES (?,?)').run(requestId, id);
      this.db.exec('COMMIT');
      return c;
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }
  saves(owner: string, id: string) {
    this.get(owner, id);
    return this.db
      .prepare(
        'SELECT id,name,created_at as createdAt FROM saves WHERE campaign=? AND owner=? ORDER BY created_at DESC LIMIT 20',
      )
      .all(id, owner);
  }
  save(owner: string, id: string, name: string) {
    const c = this.get(owner, id);
    const sid = randomUUID();
    this.db
      .prepare('INSERT INTO saves VALUES (?,?,?,?,?,?)')
      .run(sid, id, owner, name, JSON.stringify(c), new Date().toISOString());
    return sid;
  }
  load(owner: string, id: string, saveId: string) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const current = this.get(owner, id);
      const r = this.db
        .prepare('SELECT state FROM saves WHERE id=? AND campaign=? AND owner=?')
        .get(saveId, id, owner) as { state: string } | undefined;
      if (!r) throw new Error('Сохранение не найдено.');
      const c = JSON.parse(r.state) as Campaign;
      ensureLiving(c);
      c.version = current.version + 1;
      c.updatedAt = new Date().toISOString();
      this.db
        .prepare('UPDATE campaigns SET state=?,updated_at=? WHERE id=? AND owner=?')
        .run(JSON.stringify(c), c.updatedAt, id, owner);
      this.db.exec('COMMIT');
      return c;
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }
  recordUsage(
    owner: string,
    campaign: string,
    u: { calls: number; inputTokens: number; outputTokens: number; estimatedUsd: number | null },
  ) {
    this.db
      .prepare(
        'INSERT INTO ai_usage VALUES(?,?,?,?,?,?) ON CONFLICT(owner,campaign) DO UPDATE SET calls=calls+excluded.calls,input_tokens=input_tokens+excluded.input_tokens,output_tokens=output_tokens+excluded.output_tokens,usd=CASE WHEN excluded.usd IS NULL THEN usd ELSE coalesce(usd,0)+excluded.usd END',
      )
      .run(owner, campaign, u.calls, u.inputTokens, u.outputTokens, u.estimatedUsd);
  }
  usage(owner: string) {
    return this.db
      .prepare(
        'SELECT coalesce(sum(calls),0) as calls,coalesce(sum(input_tokens),0) as inputTokens,coalesce(sum(output_tokens),0) as outputTokens,sum(usd) as estimatedUsd FROM ai_usage WHERE owner=?',
      )
      .get(owner);
  }
  processed(owner: string, id: string, requestId: string) {
    this.get(owner, id);
    return !!this.db
      .prepare('SELECT id FROM requests WHERE campaign=? AND id=?')
      .get(id, requestId);
  }
  close() {
    this.db.close();
  }
}
export function publicState(c: Campaign): PublicCampaign {
  ensureLiving(c);
  const { scheduled: _, cave, npcs, living: privateLiving, ...world } = c.world;
  const living = structuredClone(privateLiving!);
  living.rumorQueue = [];
  for (const id of Object.keys(living.layouts))
    if (!c.world.visited.includes(id as typeof c.world.location)) delete living.layouts[id];
  for (const n of Object.values(living.npcs)) {
    n.secret = '';
    n.inventory = {};
    n.gold = 0;
    n.knowledge = [];
    n.rumors = [];
  }
  for (const [id, o] of Object.entries(living.objects)) {
    if (!o.visible) {
      delete living.objects[id];
      continue;
    }
    o.loot = {};
    if (!o.used) o.clue = '';
  }

  return {
    ...c,
    world: {
      ...world,
      living,
      npcs: Object.fromEntries(
        Object.entries(npcs).map(([id, n]) => [
          id,
          { relationship: n.relationship, alive: n.alive },
        ]),
      ),
      ...(c.world.visited.includes('cave') && cave ? { cave } : {}),
    },
  };
}

function assertState(c: Campaign) {
  const h = c.hero;
  if (
    ![h.gold, h.hp, h.maxHp, h.mana, h.maxMana, h.xp, h.level, c.world.tick].every(
      Number.isSafeInteger,
    ) ||
    h.gold < 0 ||
    h.hp < 0 ||
    h.hp > h.maxHp ||
    h.mana < 0 ||
    h.mana > h.maxMana
  )
    throw new Error('Изменение нарушает правила ресурсов. Действие отменено.');
  if (Object.values(h.equipment).some((id) => id && !(h.inventory[id] > 0)))
    throw new Error('Снаряжение должно принадлежать персонажу.');
  for (const inventory of [
    h.inventory,
    c.world.stock,
    ...Object.values(c.world.living?.npcs ?? {}).map((n) => n.inventory),
  ])
    if (Object.values(inventory).some((v) => !Number.isSafeInteger(v) || v < 0))
      throw new Error('Изменение нарушает правила владения предметами.');
}
