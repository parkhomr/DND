import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import type { Store } from '../server/store';
import type { WorldRoom } from '../src/lib/overworld';
import { regionOf, regions } from '../src/lib/regions';

// Import only authored room data. Never copy browser credentials, request IDs or executable SQL.
export function importAtlas(store: Store, path: string, owner: string) {
  const source = new DatabaseSync(path, { readOnly: true });
  try {
    source.exec('PRAGMA trusted_schema=OFF; PRAGMA query_only=ON;');
    const rows = source.prepare('SELECT state FROM world_rooms').all();
    const db = store.db;
    db.exec('BEGIN IMMEDIATE');
    let count = 0;
    try {
      for (const row of rows) {
        const room = JSON.parse(String(row.state)) as WorldRoom;
        if (
          !/^[\da-f-]{36}$/.test(room.id) ||
          !room.players.some((p) => p.id === room.host) ||
          room.players.length > 6 ||
          room.players.some((p) => !regions[regionOf(p)] || !Number.isFinite(p.y)) ||
          !Array.isArray(room.flags) ||
          !Array.isArray(room.enemies) ||
          !Array.isArray(room.log)
        )
          throw Error('Несовместимое сохранение');
        if (db.prepare('SELECT id FROM world_rooms WHERE id=?').get(room.id)) continue;
        room.code = randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase();
        db.prepare('INSERT INTO world_rooms VALUES (?,?,?)').run(
          room.id,
          room.code,
          JSON.stringify(room),
        );
        for (const player of room.players)
          db.prepare('INSERT INTO world_members VALUES (?,?,?)').run(
            room.id,
            player.id === room.host ? owner : randomUUID(),
            player.id,
          );
        count++;
      }
      db.exec('COMMIT');
      return count;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  } finally {
    source.close();
  }
}
