import { Graphics, readGraphics } from './Graphics';
import { History } from './History';
import { Atlas } from './Atlas';
import { regions, regionOf, STRIDE, stop, stories } from '../lib/regions';
import { Portrait } from './Portrait';
import {
  Sword,
  Sparkles,
  Shield,
  FlaskConical,
  Leaf,
  Footprints as Horse,
  Swords,
  Compass,
  Maximize,
  Mouse,
} from 'lucide-react';
import Realm3D from './Realm3D';
import { useEffect, useRef, useState } from 'react';
import { api, post, requestId } from '../lib/api';
import {
  PLACES,
  encounter,
  techniques,
  contenders,
  cell,
  inside,
  clearPath,
  tactical,
  objective,
  films,
  WORLD_WIDTH,
  WORLD_HEIGHT,
  terrain,
  distance,
  choices,
  questJournal,
  type RoomView,
  type WorldAction,
  type Point,
} from '../lib/overworld';
import type { ClassId } from '../lib/types';
import { Icon } from './Icons';
type WorldFilm = NonNullable<RoomView['film']>;
const CLASSES: Record<ClassId, string> = {
  warrior: 'Воин',
  rogue: 'Плут',
  mage: 'Маг',
  warden: 'Хранитель',
};
const COLORS = ['#f4d28b', '#86cbe0', '#d3a0ed', '#9ddba8', '#efaa94', '#80ffe8'];
const TILES = {
  grass: '#263d30',
  forest: '#1c332b',
  road: '#6e6550',
  water: '#244d5d',
  rock: '#41494a',
};
// Routes depend only on rounded position and static geography. Reuse them on HUD and network ticks.
const paths = new Map<string, Point[]>();
function pathTo(start: Point, goal: Point) {
  const key = [Math.round(start.x), Math.round(start.y), goal.x, goal.y].join(',');
  if (!paths.has(key)) {
    if (paths.size >= 256) paths.clear();
    paths.set(key, findRoute(start, goal));
  }
  return paths.get(key)!;
}
function findRoute(start: Point, goal: Point): Point[] {
  start = cell(start);
  const queue = [start],
    seen = new Map<string, Point | null>([[`${start.x},${start.y}`, null]]);
  for (let i = 0; i < queue.length; i++) {
    const p = queue[i];
    if (p.x === goal.x && p.y === goal.y) {
      const path: Point[] = [];
      let at: Point | null = p;
      while (at && (at.x !== start.x || at.y !== start.y)) {
        path.unshift(at);
        at = seen.get(`${at.x},${at.y}`) ?? null;
      }
      return path;
    }
    for (const [dx, dy] of [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ]) {
      const next = { x: p.x + dx, y: p.y + dy },
        key = `${next.x},${next.y}`;
      if (!seen.has(key) && clearPath(p, next)) {
        seen.set(key, p);
        queue.push(next);
      }
    }
  }
  return [];
}
export function OpenWorld({ onBack }: { onBack: () => void }) {
  const [room, setRoom] = useState<RoomView | null>(null);
  const [overview, setOverview] = useState(false);
  const [panel, panelTo] = useState('');
  const [link, setLink] = useState('');
  const desktop = window.realms;
  const [graphics, applyGraphics] = useState(readGraphics);
  function overlay(key: string) {
    document.exitPointerLock?.();
    held.current.clear();
    tap.current = null;
    if (key === 'quests' || key === 'party' || key === 'nearby') setTab(key);
    panelTo((old) => (old === key ? '' : key));
  }
  useEffect(() => {
    if (!desktop || !room) return;
    const keys: Record<string, string> = {
      KeyE: 'nearby',
      KeyI: 'gear',
      KeyJ: 'quests',
      Tab: 'party',
      Escape: 'menu',
    };
    const hotkey = (e: KeyboardEvent) => {
      if (
        e.repeat ||
        document.querySelector('dialog[open]') ||
        (e.target as HTMLElement).closest('input,textarea,select')
      )
        return;
      if (e.code === 'KeyM') {
        setOverview((v) => !v);
        panelTo('');
        return;
      }
      if (e.code === 'Escape' && (panel || overview)) {
        panelTo('');
        setOverview(false);
        return;
      }
      if (keys[e.code]) {
        e.preventDefault();
        overlay(keys[e.code]);
      }
    };
    window.addEventListener('keydown', hotkey);
    return () => window.removeEventListener('keydown', hotkey);
  }, [room?.id, panel, overview]);
  const [atlas, setAtlas] = useState(false);
  const [rooms, setRooms] = useState<{ id: string; name: string; code: string }[]>([]);
  const [name, setName] = useState('Путник');
  const [classId, setClassId] = useState<ClassId>('warrior');
  const [code, setCode] = useState(location.hash.match(/^#join=([A-F0-9]{12})$/)?.[1] ?? '');
  const [ping, setPing] = useState(0);
  const heading = useRef(0);
  const clockOffset = useRef(0);
  const held = useRef(new Map<string, Point>());
  const [clock, tick] = useState(Date.now);
  const [manual, setManual] = useState(false);
  useEffect(() => {
    if (!room?.enemies.length) return;
    const timer = setInterval(() => tick(Date.now()), 150);
    return () => clearInterval(timer);
  }, [room?.enemies.length]);
  const [tracking, track] = useState(0);
  const [tool, equip] = useState<'attack' | 'potion' | 'smoke' | 'mount'>('attack');
  const [scene, showScene] = useState<WorldFilm>();
  const [line, setLine] = useState(1);
  const stage = useRef<HTMLDivElement>(null);
  const [locked, setLocked] = useState(false);
  useEffect(() => {
    const change = () => setLocked(!!document.pointerLockElement);
    document.addEventListener('pointerlockchange', change);
    return () => document.removeEventListener('pointerlockchange', change);
  }, []);
  useEffect(() => {
    if (!scene) return;
    setLine(1);
    const t = setTimeout(() => setLine(2), 4200),
      end = setTimeout(() => showScene(undefined), 9000);
    return () => {
      clearTimeout(t);
      clearTimeout(end);
    };
  }, [scene]);
  const [flat, setFlat] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [connected, setConnected] = useState(true);
  const [compact, setCompact] = useState(() => window.matchMedia('(max-width: 760px)').matches);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 760px)');
    const change = () => setCompact(media.matches);
    media.addEventListener('change', change);
    return () => media.removeEventListener('change', change);
  }, []);
  const [tab, setTab] = useState<'nearby' | 'quests' | 'party'>('nearby');
  const [selected, setSelected] = useState('');
  const [idea, setIdea] = useState('');
  const [dc, setDc] = useState(12);
  const tap = useRef<Point | null>(null);
  const [chat, setChat] = useState('');
  const [destination, setDestination] = useState<Point | null>(null);
  const latest = useRef(room),
    inFlight = useRef(false),
    key = useRef<Point | null>(null);
  const lastMove = useRef(0);
  const pending = useRef<WorldAction | null>(null);
  const update = (r: RoomView) => {
    const old = latest.current;
    if (old && old.id === r.id && r.version <= old.version) return;
    if (
      old &&
      r.film &&
      regionOf(r.players.find((h) => h.id === r.me)!) ===
        regionOf(r.players.find((h) => h.id === r.film!.actor)!) &&
      r.film.id !== old.film?.id &&
      !encounter(
        r,
        r.players.find((a) => a.id === r.me)!,
      )
    ) {
      showScene(r.film);
      setDestination(null);
      held.current.clear();
      tap.current = null;
      document.exitPointerLock?.();
    }
    latest.current = r;
    setRoom(r);
  };
  useEffect(() => {
    void api<typeof rooms>('/rooms')
      .then(setRooms)
      .catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    if (!room) return;
    const controller = new AbortController();
    const measure = async () => {
      const start = performance.now();
      try {
        const { serverTime } = await api<{ serverTime?: number }>('/status', {
          signal: controller.signal,
        });
        if (serverTime)
          clockOffset.current = serverTime - Date.now() + (performance.now() - start) / 2;
        setPing(Math.round(performance.now() - start));
        setConnected(true);
      } catch {
        if (active) setConnected(false);
      }
    };
    const meter = setInterval(measure, 2500);
    void measure();
    let active = true,
      timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const next = await api<RoomView>(`/rooms/${room.id}?after=${latest.current?.version}`, {
          signal: controller.signal,
        });
        if (active) {
          update(next);
          setConnected(true);
        }
      } catch {
        if (active) {
          setConnected(false);
          timer = setTimeout(poll, 1000);
          return;
        }
      }
      if (active) timer = setTimeout(poll, 20);
    };
    timer = setTimeout(poll, 20);
    return () => {
      active = false;
      controller.abort();
      clearInterval(meter);
      clearTimeout(timer);
    };
  }, [room?.id]);
  async function enter(join: boolean) {
    setBusy(true);
    setError('');
    try {
      const r = await post<RoomView>(join ? '/rooms/join' : '/rooms', {
        name,
        classId,
        ...(join ? { code: code.trim() } : {}),
      });
      update(r);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function act(action: WorldAction) {
    const current = latest.current;
    if (!current) return false;
    if (inFlight.current) {
      if (action.type !== 'move' && action.type !== 'walk' && !pending.current) {
        pending.current = action;
        return true;
      }
      return false;
    }
    if (action.type === 'walk' || action.type === 'move') {
      if (performance.now() - lastMove.current < 97) return false;
      lastMove.current = performance.now();
    }
    inFlight.current = true;
    try {
      update(
        await post<RoomView>(`/rooms/${current.id}/actions`, {
          requestId: requestId(),
          action,
        }),
      );
      setConnected(true);
      setError('');
      return true;
    } catch (e) {
      if (
        (action.type === 'move' || action.type === 'walk') &&
        (e as Error).message.includes('Слишком быстро')
      )
        return false;
      if (action.type === 'walk' && (e as Error).message.includes('Путь закрыт')) return false;
      setError((e as Error).message);
      setDestination(null);
      held.current.clear();
      key.current = tap.current = null;
      return false;
    } finally {
      inFlight.current = false;
      if (pending.current) {
        const next = pending.current;
        pending.current = null;
        void actionRef.current(next);
      }
    }
  }
  const actionRef = useRef(act);
  actionRef.current = act;
  useEffect(() => {
    if (!room) return;
    const directions: Record<string, Point> = {
      ArrowUp: { x: 0, y: -1 },
      KeyW: { x: 0, y: -1 },
      ArrowDown: { x: 0, y: 1 },
      KeyS: { x: 0, y: 1 },
      ArrowLeft: { x: -1, y: 0 },
      KeyA: { x: -1, y: 0 },
      ArrowRight: { x: 1, y: 0 },
      KeyD: { x: 1, y: 0 },
    };
    const down = (e: KeyboardEvent) => {
      if (
        (e.target as HTMLElement).closest('input,textarea,select') ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey
      )
        return;
      if (document.querySelector('dialog[open]')) return;
      if (/^Digit[1-4]$/.test(e.code))
        equip((['attack', 'potion', 'smoke', 'mount'] as const)[Number(e.code.slice(-1)) - 1]);
      if (e.code === 'KeyE') {
        document.exitPointerLock?.();
        setSelected('');
        setTab('nearby');
        document.querySelector('.ow-sidebar-content')?.scrollTo(0, 0);
      }

      if (directions[e.code]) {
        e.preventDefault();
        if (e.repeat) return;
        const step = directions[e.code];
        held.current.set(e.code, step);
        tap.current = step;
        setSelected('');
        showScene(undefined);
        setDestination(null);
      }
    };
    const up = (e: KeyboardEvent) => {
      held.current.delete(e.code);
    };
    const blur = () => {
      held.current.clear();
      key.current = tap.current = null;
      setDestination(null);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
      key.current = null;
    };
  }, [room?.id]);
  useEffect(() => {
    if (!room) return;
    const timer = setInterval(() => {
      if (inFlight.current) return;
      const r = latest.current,
        p = r?.players.find((p) => p.id === r.me);
      if (!p) return;
      const combat = tactical(r!, p);
      const keys = [...held.current.values()];
      const direction = keys.length
        ? keys.reduce((v, k) => ({ x: v.x + k.x, y: v.y + k.y }), { x: 0, y: 0 })
        : tap.current;
      if (!direction && destination) {
        if (combat) {
          setDestination(null);
          return;
        }
        const next = pathTo(p, destination)[0];
        if (!next) {
          setDestination(null);
          return;
        }
        void actionRef.current({ type: 'move', dx: next.x - cell(p).x, dy: next.y - cell(p).y });
        return;
      }
      if (!direction) return;
      tap.current = null;
      const a = heading.current,
        c = Math.cos(a),
        s = Math.sin(a);
      let dx = direction.x * c + direction.y * s,
        dy = direction.y * c - direction.x * s;
      if (!dx && !dy) return;
      const scale = (p.riding ? 0.91 : 0.53) / Math.hypot(dx, dy);
      dx *= scale;
      dy *= scale;
      if (!clearPath(p, { x: p.x + dx, y: p.y + dy })) {
        if (clearPath(p, { x: p.x + dx, y: p.y })) dy = 0;
        else if (clearPath(p, { x: p.x, y: p.y + dy })) dx = 0;
        else return;
      }
      if (Math.hypot(dx, dy) > 0.001) void actionRef.current({ type: 'walk', dx, dy });
    }, 120);
    return () => clearInterval(timer);
  }, [room?.id, destination, room?.players.find((p) => p.id === room.me)?.riding]);
  if (!room)
    return (
      <main className="ow-lobby" id="main-content">
        <button className="text-button" onClick={onBack}>
          {desktop ? '← Местные миры' : '← Главное меню'}
        </button>
        <div className="ow-lobby-intro">
          <span className="eyebrow">ХРОНИКИ ВЕЙРА · 1–6 ИГРОКОВ</span>
          <h1>
            За пределами
            <br />
            <em>известного.</em>
          </h1>
          <p>
            Один мир. Разные пути. Исследуйте Пограничье вместе или отправляйтесь навстречу
            собственной истории.
          </p>
        </div>
        <section className="ow-entry">
          {location.hash.startsWith('#claim=') && (
            <button
              className="button primary"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  const r = await post<RoomView>('/rooms/claim', { key: location.hash.slice(7) });
                  history.replaceState(null, '', '/');
                  update(r);
                } catch (e) {
                  setError((e as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              Вернуться к своему герою
            </button>
          )}
          <h2>Ваш путешественник</h2>
          {desktop && (
            <>
              <label>
                Ссылка ведущего
                <input
                  value={link}
                  onChange={(e) => setLink(e.target.value.trim())}
                  placeholder="https://…trycloudflare.com/#join=…"
                />
              </label>
              <button
                className="button"
                disabled={busy || !link}
                onClick={async () => {
                  setBusy(true);
                  try {
                    setError('Проверяем связь с ведущим…');
                    const hash = await desktop.connect(link);
                    history.replaceState(null, '', '/' + hash);
                    setCode(hash.startsWith('#join=') ? hash.slice(6) : '');
                    setRooms(await api<typeof rooms>('/rooms'));
                    setError('Ведущий на связи. Выберите героя.');
                  } catch (e) {
                    setError(
                      (e as Error).message.split('Error: ').at(-1) || 'Проверьте приглашение',
                    );
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Открыть приглашение
              </button>
            </>
          )}
          <p>Новая совместная история; одиночные сохранения остаются отдельными.</p>
          <label>
            Имя
            <input value={name} maxLength={30} onChange={(e) => setName(e.target.value)} />
          </label>
          <label>
            Класс
            <select value={classId} onChange={(e) => setClassId(e.target.value as ClassId)}>
              {Object.entries(CLASSES).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <button
            className="button primary"
            disabled={busy || name.trim().length < 2}
            onClick={() => void enter(false)}
          >
            Создать открытый мир <Icon name="arrow" size={18} />
          </button>
          <div className="ow-divider">или присоединитесь к друзьям</div>
          <label>
            Код приглашения
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              maxLength={12}
              placeholder="12 символов"
            />
          </label>
          <button
            className="button"
            disabled={busy || code.trim().length !== 12 || name.trim().length < 2}
            onClick={() => void enter(true)}
          >
            Присоединиться
          </button>
          {desktop && !location.hash && (
            <button
              className="text-button"
              disabled={busy}
              onClick={async () => {
                try {
                  const result = await desktop.action('import');
                  setError(result);
                  setRooms(await api<typeof rooms>('/rooms'));
                } catch {
                  setError('Проверьте сохранение и завершите сервер перед импортом.');
                }
              }}
            >
              Импортировать миры из atlas.sqlite
            </button>
          )}
          {rooms.length > 0 && (
            <div className="ow-resume">
              <h3>Ваши миры</h3>
              {rooms.map((r) => (
                <button
                  key={r.id}
                  disabled={busy}
                  onClick={() => {
                    setBusy(true);
                    void api<RoomView>(`/rooms/${r.id}`)
                      .then(update)
                      .catch((e) => setError(e.message))
                      .finally(() => setBusy(false));
                  }}
                >
                  {r.name}
                  <span>Продолжить →</span>
                </button>
              ))}
            </div>
          )}
          {error && (
            <p role="alert" className="ow-error">
              {error}
            </p>
          )}
        </section>
        <div className="ow-lobby-notes">
          <span>✦ Суд над эхом · основная история</span>
          <span>☾ Дом без рассвета · хоррор</span>
          <span>⚓ Последнее письмо · детектив</span>
        </div>
      </main>
    );
  const me = room.players.find((p) => p.id === room.me)!;
  const zone = regionOf(me),
    region = regions[zone],
    offset = STRIDE * zone;
  const localPlaces = PLACES.filter((h) => regionOf(h) === zone);
  const localStory = localPlaces.find((h) => h.id === 'site' + zone);
  const choice = room.flags.find((f) => f.startsWith('site' + zone + ':'));
  const guide = objective(room, tracking, me),
    combat = tactical(room, me);
  const enemy = encounter(room, me);
  const remaining = (at?: number) => Math.max(0, ((at ?? 0) - clock) / 1000);
  const tell = enemy?.tell;
  const goal = guide?.place;
  const route = goal ? pathTo(me, { x: goal.x, y: goal.y + 1 }) : [];
  const waypoint =
    route
      .slice(0, 8)
      .reverse()
      .find((pt) => clearPath(me, pt)) ?? route[0];
  const currentHouse = inside(me);
  const useTool = () => {
    if (tool === 'attack' || combat) {
      const foe = room.enemies
        .filter((e) => Math.hypot(e.x - me.x, e.y - me.y) <= (me.classId === 'mage' ? 4.5 : 1.8))
        .sort((a, b) => distance(a, me) - distance(b, me))[0];
      if (foe) void act({ type: 'attack', target: foe.id });
      else setError('Нет противника в пределах досягаемости.');
    } else if (tool === 'potion') void act({ type: 'potion' });
    else void act({ type: 'gear', use: tool });
  };
  const near = localPlaces.filter((p) => distance(p, me) <= 2);
  const place = localPlaces.find((p) => p.id === selected) ?? near[0];
  const viewW = overview ? WORLD_WIDTH : compact ? 17 : 25,
    viewH = overview ? WORLD_HEIGHT : 19;
  const left = overview
    ? offset
    : Math.max(
        offset,
        Math.min(offset + WORLD_WIDTH - viewW, Math.round(me.x) - Math.floor(viewW / 2)),
      );
  const top = overview ? 0 : Math.max(0, Math.min(WORLD_HEIGHT - viewH, Math.round(me.y) - 9));
  const tiles = [];
  if (overview || flat)
    for (let y = top; y < top + viewH; y++)
      for (let x = left; x < left + viewW; x++) {
        const t = terrain(x, y),
          seed = (x * 13 + y * 7) % 5;
        tiles.push(
          <g key={`${x}:${y}`}>
            <rect
              x={x}
              y={y}
              width="1.02"
              height="1.02"
              fill={
                zone
                  ? '#' +
                    (t === 'grass' ? region.land : t === 'forest' ? region.rock : region[t])
                      .toString(16)
                      .padStart(6, '0')
                  : TILES[t]
              }
            />
            {t === 'forest' ? (
              <>
                <path
                  d={`M${x + 0.5} ${y + 0.08}l.36 .68h-.72z`}
                  fill={seed < 2 ? '#385b40' : '#2b4a36'}
                />
                <path d={`M${x + 0.5} ${y + 0.58}v.3`} stroke="#192a23" strokeWidth=".09" />
              </>
            ) : t === 'water' ? (
              <path
                d={`M${x + 0.2} ${y + 0.6}q.15 -.12 .3 0t.3 0`}
                stroke="#54808a"
                strokeWidth=".04"
                fill="none"
              />
            ) : t === 'rock' ? (
              <path d={`M${x + 0.12} ${y + 0.8}l.3 -.6 .43 .6z`} fill="#69716a" />
            ) : t === 'grass' ? (
              <path
                d={`M${x + 0.25} ${y + 0.7}l.06 -.16m.06 .16l.05 -.12`}
                stroke="#4d6542"
                strokeWidth=".04"
              />
            ) : null}
          </g>,
        );
      }
  return (
    <main className="ow-shell" id="main-content">
      {atlas && (
        <Atlas
          room={room}
          me={me}
          close={() => setAtlas(false)}
          travel={(i) => {
            setAtlas(false);
            setSelected('');
            setOverview(false);
            showScene(undefined);
            heading.current = 0;
            setTab('nearby');
            void act({ type: 'travel', region: i });
          }}
          returnToCoach={() => {
            setAtlas(false);
            setOverview(false);
            setDestination(stop(zone));
            setSelected(zone ? '' : 'inn');
          }}
        />
      )}
      {desktop && (
        <nav className="desktop-nav">
          <button onClick={() => overlay('nearby')}>E · Рядом</button>
          <button onClick={() => overlay('gear')}>I · Сумка</button>
          <button onClick={() => overlay('quests')}>J · Журнал</button>
          <button onClick={() => overlay('party')}>Tab · Отряд</button>
          <button
            onClick={() => {
              panelTo('');
              setAtlas(true);
              setDestination(null);
              held.current.clear();
              tap.current = null;
            }}
            disabled={combat}
          >
            Атлас
          </button>
          <button onClick={() => overlay('menu')}>Esc · Меню</button>
        </nav>
      )}
      <header className={'ow-header ' + (panel === 'menu' ? 'open' : '')}>
        {desktop && (
          <>
            <strong>{region.name}</strong>
            <Graphics
              apply={(g) => {
                heading.current = 0;
                applyGraphics(g);
                panelTo('');
              }}
            />
            <small>WASD · движение　 M · карта　 1–4 · действия</small>
            <button className="button" onClick={() => desktop.action('fullscreen')}>
              Полный экран
            </button>
            <button className="button" onClick={() => desktop.action('windowed')}>
              В окне
            </button>
          </>
        )}
        <button className="ow-brand" onClick={onBack}>
          ✦{' '}
          <span>
            ЖИВЫЕ МИРЫ<small>Пограничье · свободное путешествие</small>
          </span>
        </button>
        <span className="ow-online">
          <i className={connected ? 'live-dot' : ''} />
          <span>{connected ? 'Мир на связи' : 'Восстанавливаем связь…'}</span>
          {connected && !!ping && <small>{ping} мс</small>}
        </span>
        <button
          className="button"
          onClick={() => {
            void navigator.clipboard
              ?.writeText(room.code)
              .then(() => setError('Код скопирован. Передайте его друзьям.'))
              .catch(() => setError(`Код комнаты: ${room.code}`));
          }}
        >
          Код: {room.code} <Icon name="users" size={15} />
        </button>
        <button
          className="button"
          onClick={async () => {
            try {
              if (desktop) setError('Открываем сервер и ждём регистрации адреса…');
              const status = desktop
                ? { publicUrl: await desktop.action('host'), coopOnly: true }
                : await api<{ publicUrl?: string; coopOnly?: boolean }>('/status');
              if (status.coopOnly && !status.publicUrl) {
                setError('Туннель ещё не подключён.');
                return;
              }
              const link = (status.publicUrl || location.origin) + '/#join=' + room.code;
              try {
                await navigator.clipboard.writeText(link);
                setError('Ссылка скопирована · ' + link);
              } catch {
                if (desktop) setError(link);
                else window.prompt('Ссылка для друзей', link);
              }
            } catch (e) {
              setError((e as Error).message);
            }
          }}
        >
          Пригласить по ссылке
        </button>
        <button aria-label="Выйти в меню" onClick={onBack}>
          ✕
        </button>
      </header>
      <div className="ow-layout">
        <section className="ow-map-column">
          <div className={'ow-map-heading ' + (overview ? 'open' : '')}>
            <div>
              <span className="eyebrow">
                {region.name} · {region.weather}
              </span>
              <h1>{near[0]?.name ?? region.name}</h1>
            </div>
            <button
              className="button atlas-open"
              disabled={combat}
              onClick={() => {
                setAtlas(true);
                setDestination(null);
                held.current.clear();
                tap.current = null;
              }}
            >
              Атлас · {regions.length} земель
            </button>
            <button
              className="button"
              onClick={() => {
                heading.current = 0;
                setOverview(!overview);
              }}
            >
              {overview ? 'Вернуться' : 'Весь мир'} <Icon name="map" size={16} />
            </button>
          </div>
          <div ref={stage} className={`ow-map ${overview ? 'overview' : ''}`}>
            {!overview && !flat ? (
              <Realm3D
                key={zone + '-' + JSON.stringify(graphics)}
                graphics={graphics}
                room={room}
                heading={heading}
                clockOffset={clockOffset}
                fallback={() => {
                  setFlat(true);
                  setError('WebGL недоступен. Включена карта.');
                }}
                select={(id) => {
                  panelTo('nearby');
                  setSelected(id);
                  setTab('nearby');
                }}
                useTool={useTool}
                scene={scene}
                goal={goal}
                waypoint={waypoint}
                combat={combat}
              />
            ) : (
              <svg
                viewBox={`${left} ${top} ${viewW} ${viewH}`}
                role="img"
                aria-label={`Открытый мир. ${me.name}: ${me.x}, ${me.y}. Используйте WASD или стрелки.`}
              >
                {tiles}
                {localPlaces.map((p) => (
                  <g
                    key={p.id}
                    className="ow-landmark"
                    onClick={(e) => {
                      e.stopPropagation();
                      panelTo('nearby');
                      setSelected(p.id);
                      document.querySelector('.ow-sidebar-content')?.scrollTo(0, 0);
                      setTab('nearby');
                    }}
                  >
                    <rect
                      x={p.x - 0.25}
                      y={p.y - 0.45}
                      width="1.5"
                      height="1.5"
                      rx=".2"
                      fill={
                        p.kind === 'horror'
                          ? '#3e304b'
                          : p.kind === 'detective'
                            ? '#264858'
                            : '#504733'
                      }
                      stroke={p.kind === 'main' ? '#e1c88a' : '#9aa698'}
                      strokeWidth=".06"
                    />
                    <text
                      x={p.x + 0.5}
                      y={p.y + 0.6}
                      textAnchor="middle"
                      fontSize="1"
                      fill="#f2e3bf"
                    >
                      {p.icon}
                    </text>
                    {!overview && (
                      <text
                        x={p.x + 0.5}
                        y={p.y - 0.7}
                        textAnchor="middle"
                        fontSize=".38"
                        fill="#fff0c9"
                        stroke="#17251f"
                        strokeWidth=".08"
                        paintOrder="stroke"
                      >
                        {p.name}
                      </text>
                    )}
                  </g>
                ))}
                {destination && (
                  <circle
                    cx={destination.x + 0.5}
                    cy={destination.y + 0.5}
                    r=".35"
                    fill="none"
                    stroke="#f4d28b"
                    strokeWidth=".08"
                    strokeDasharray=".15 .1"
                  />
                )}
                {room.enemies.map((e) => (
                  <g
                    key={e.id}
                    onClick={(ev) => {
                      ev.stopPropagation();
                      void act({ type: 'attack', target: e.id });
                    }}
                  >
                    <circle
                      cx={e.x + 0.5}
                      cy={e.y + 0.5}
                      r=".45"
                      fill="#943d43"
                      stroke="#efb1aa"
                      strokeWidth=".07"
                    />
                    <text
                      x={e.x + 0.5}
                      y={e.y + 0.68}
                      fontSize=".55"
                      textAnchor="middle"
                      fill="white"
                    >
                      ⚔
                    </text>
                    <text
                      x={e.x + 0.5}
                      y={e.y - 0.2}
                      fontSize=".4"
                      textAnchor="middle"
                      fill="#ffc9be"
                    >
                      {e.hp}/{e.maxHp}
                    </text>
                  </g>
                ))}
                {room.players.map((p, i) => (
                  <g
                    key={p.id}
                    className="ow-token"
                    style={{ transform: `translate(${p.x + 0.5}px, ${p.y + 0.5}px)` }}
                  >
                    <ellipse cy=".38" rx=".42" ry=".16" fill="#101b18" opacity=".6" />
                    {p.id === me.id && (
                      <circle r=".55" fill="none" stroke={COLORS[i]} strokeWidth=".04" />
                    )}
                    <path
                      d="M-.27 .33L-.2 -.1 .2 -.1 .27 .33Z"
                      fill={COLORS[i]}
                      stroke="#17251f"
                      strokeWidth=".04"
                    />
                    <circle cy="-.2" r=".19" fill="#ecd5b1" />
                    <text
                      y="-.8"
                      textAnchor="middle"
                      fontSize=".42"
                      fill={COLORS[i]}
                      stroke="#15271d"
                      strokeWidth=".08"
                      paintOrder="stroke"
                    >
                      {p.name}
                      {p.id === me.id ? ' · вы' : ''}
                    </text>
                  </g>
                ))}
              </svg>
            )}
            {overview && (
              <div className="ow-compass">
                С<br />✧
              </div>
            )}
            {guide && !combat && !scene && (
              <button
                className="guide-card"
                onClick={() => {
                  if (guide.place.id === 'coach') {
                    setAtlas(true);
                    setDestination(null);
                    return;
                  }
                  panelTo('nearby');
                  setSelected(guide.place.id);
                  setTab('nearby');
                }}
              >
                <small>
                  <Compass size={14} /> {guide.title} · {guide.place.name}
                </small>
                {guide.text} ·{' '}
                {distance(me, guide.place) <= 2
                  ? 'Здесь'
                  : Math.ceil(Math.hypot(me.x - guide.place.x, me.y - guide.place.y)) + ' м'}
              </button>
            )}
            {!overview && !scene && (
              <div className="play-tools">
                <button
                  onClick={() => {
                    if (document.fullscreenElement) void document.exitFullscreen();
                    else void stage.current?.requestFullscreen?.();
                  }}
                >
                  <Maximize size={15} /> Экран
                </button>
                <button
                  onClick={() => {
                    if (locked) document.exitPointerLock();
                    else stage.current?.querySelector('canvas')?.requestPointerLock?.();
                  }}
                >
                  <Mouse size={15} /> {locked ? 'Esc · курсор' : 'Обзор мышью'}
                </button>
              </div>
            )}
            {!overview && !scene && (
              <>
                <div className="party-rail">
                  {room.players.map((h, i) => (
                    <div
                      title={h.name}
                      className={tell?.target === h.id ? 'turn-active' : ''}
                      key={h.id}
                    >
                      <Portrait
                        index={{ mage: 2, warden: 3, rogue: 1, warrior: 0 }[h.classId]}
                        label={h.name}
                      />
                      <span>{h.name}</span>
                      <progress value={h.hp} max={h.maxHp} />
                    </div>
                  ))}
                </div>
                {enemy && (
                  <div className="combat-note">
                    <small>
                      {tell
                        ? tell.title +
                          ' · ' +
                          room.players.find((h) => h.id === tell.target)?.name +
                          ' · ' +
                          remaining(tell.at).toFixed(1) +
                          ' с'
                        : remaining(enemy.exposed)
                          ? 'Уязвимость · +4 урона'
                          : 'Страж оценивает угрозу'}
                    </small>
                    <strong>
                      {enemy.name} {enemy.hp} / {enemy.maxHp}
                    </strong>
                    <progress value={enemy.hp} max={enemy.maxHp} />
                    <span>
                      {remaining(me.guardUntil)
                        ? 'Блок активен'
                        : tell
                          ? 'Выйдите из круга или поставьте блок'
                          : 'Двигайтесь · ЛКМ — атака'}
                    </span>
                  </div>
                )}
                <div className="quick-slots">
                  {enemy ? (
                    <>
                      {[
                        {
                          type: 'attack',
                          ready: me.attackReady,
                          name: me.classId === 'mage' ? 'Чары' : 'Удар',
                          icon: Sword,
                          desc: 'd20 против 11 · +2 за союзника рядом с врагом',
                        },
                        {
                          type: 'technique',
                          ready: me.skillReady,
                          name: techniques[me.classId][0],
                          icon: Sparkles,
                          desc: techniques[me.classId][1] + ' · 7,5 с',
                        },
                        {
                          type: 'guard',
                          ready: me.guardReady,
                          name: 'Блок',
                          icon: Shield,
                          desc: 'Блок на 1,9 с. Парирование открывает цель для союзников.',
                        },
                      ].map((b) => (
                        <button
                          key={b.type}
                          disabled={!!remaining(b.ready)}
                          title={b.desc}
                          onClick={() =>
                            void act({
                              type: b.type as 'attack' | 'technique' | 'guard',
                              target: enemy.id,
                            })
                          }
                        >
                          <b.icon size={21} />
                          {remaining(b.ready) ? remaining(b.ready).toFixed(1) + ' с' : b.name}
                        </button>
                      ))}
                      <button
                        disabled={!me.potions || me.hp === me.maxHp}
                        onClick={() => void act({ type: 'potion' })}
                      >
                        <FlaskConical size={21} />
                        Зелье ×{me.potions}
                      </button>
                    </>
                  ) : (
                    (['attack', 'potion', 'smoke', 'mount'] as const).map((v, i) => {
                      const Glyph = [
                        me.classId === 'mage' ? Sparkles : Swords,
                        FlaskConical,
                        Leaf,
                        Horse,
                      ][i];
                      return (
                        <button
                          key={v}
                          className={tool === v ? 'chosen' : ''}
                          onClick={() => equip(v)}
                        >
                          <Glyph size={20} />
                          {
                            [
                              '1 · ' + (me.classId === 'mage' ? 'Чары' : 'Атака'),
                              '2 · Зелье ×' + me.potions,
                              '3 · Дым ×' + (me.weed ?? 1),
                              '4 · Конь',
                            ][i]
                          }
                        </button>
                      );
                    })
                  )}
                </div>
                {error && (
                  <div className="play-error" onClick={() => setError('')}>
                    {error}
                  </div>
                )}
              </>
            )}
            {me.focus && !scene ? <div className="focus-haze" /> : null}
            {enemy && !scene && (
              <div key={room.log.at(-1)?.id} className="battle-feedback">
                {room.log.at(-1)?.text}
              </div>
            )}
            {currentHouse && !scene && (
              <div className="house-note">Внутри · {currentHouse.name}</div>
            )}
            {scene && (
              <div className="film-caption" key={scene.id}>
                <b>{films[scene.key][0]}</b>
                <p>{films[scene.key][line]}</p>
                <button onClick={() => showScene(undefined)}>Пропустить у меня</button>
              </div>
            )}
            <div className="full-actions" hidden={!!scene}>
              {near.flatMap((n) =>
                choices(room, n.id).map((c) => (
                  <button
                    key={n.id + c.id}
                    onClick={() => void act({ type: 'interact', place: n.id, choice: c.id })}
                  >
                    {c.label}
                  </button>
                )),
              )}
            </div>
          </div>
          <div className="ow-controls">
            <span>
              <kbd>W A S D</kbd> / стрелки · Мышь — обзор · Клик — выбранное действие · Esc — курсор
            </span>
            <button
              onClick={() => {
                setDestination(null);
                held.current.clear();
                key.current = tap.current = null;
              }}
            >
              Остановиться
            </button>
            <div className="ow-dpad">
              {[
                [0, -1, '↑'],
                [-1, 0, '←'],
                [0, 1, '↓'],
                [1, 0, '→'],
              ].map(([x, y, label]) => (
                <button
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    setDestination(null);
                    setSelected('');
                    held.current.set('pad', { x: Number(x), y: Number(y) });
                    tap.current = { x: Number(x), y: Number(y) };
                  }}
                  onLostPointerCapture={() => held.current.delete('pad')}
                  key={label}
                  aria-label={`Двигаться ${label}`}
                  onClick={(e) => {
                    if (e.detail) return;
                    setDestination(null);
                    setSelected('');
                    if (!held.current.has('pad')) tap.current = { x: Number(x), y: Number(y) };
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="ow-status">
            <span className="ow-avatar">{me.name.slice(0, 1)}</span>
            <div>
              <strong>
                {me.name}
                {me.edge ? ' · +3' : ''}
              </strong>
              <small>
                {CLASSES[me.classId]} · уровень {1 + Math.floor(me.xp / 100)}
              </small>
            </div>
            <div className="ow-health">
              <span>
                Здоровье {me.hp}/{me.maxHp}
              </span>
              <progress value={me.hp} max={me.maxHp} />
            </div>
            <span className="ow-gold">◈ {me.gold}</span>
            <button
              className="button"
              disabled={!me.potions || me.hp === me.maxHp}
              onClick={() => void act({ type: 'potion' })}
            >
              Зелье ×{me.potions}
            </button>
          </div>
          <div className={'gear-row ' + (panel === 'gear' ? 'open' : '')}>
            <button onClick={() => void act({ type: 'gear', use: 'mount' })}>
              {me.riding ? 'Спешиться' : 'В седло'} · {me.stamina ?? 40}/40
            </button>
            <button
              disabled={!me.potions || (me.saddle ?? 0) >= 6}
              onClick={() => void act({ type: 'gear', use: 'stash' })}
            >
              Убрать зелье · {me.saddle ?? 0}/6
            </button>
            <button disabled={!me.saddle} onClick={() => void act({ type: 'gear', use: 'take' })}>
              Достать зелье
            </button>
            <button
              disabled={!!me.focus || !(me.weed ?? 1)}
              onClick={() => void act({ type: 'gear', use: 'smoke' })}
            >
              {me.focus
                ? 'Вдохновение +2 · ' + me.focus + ' броска'
                : 'Курить коноплю ×' + (me.weed ?? 1)}
            </button>
            {near.some((n) => ['inn', 'camp'].includes(n.id)) && (
              <button
                disabled={me.gold < 5}
                onClick={() => void act({ type: 'gear', use: 'buyWeed' })}
              >
                Купить коноплю · 5 ◈
              </button>
            )}
            <small>
              Отдых восполняет силы коня. Сумка защищает зелья при поражении. Лунная конопля даёт +2
              на три броска.
            </small>
          </div>
          {error && (
            <div role="alert" className="ow-error">
              {error}
              <button aria-label="Закрыть" onClick={() => setError('')}>
                ×
              </button>
            </div>
          )}
        </section>
        <aside
          className={'ow-sidebar ' + (['party', 'nearby', 'quests'].includes(panel) ? 'open' : '')}
        >
          <nav>
            {(['nearby', 'quests', 'party'] as const).map((t, i) => (
              <button
                key={t}
                className={tab === t ? 'active' : ''}
                onClick={() => {
                  setTab(t);
                  panelTo(t);
                }}
              >
                {['Рядом', 'Истории', `Отряд · ${room.players.length}`][i]}
              </button>
            ))}
          </nav>
          <div className="ow-sidebar-content">
            {tab === 'nearby' ? (
              <>
                <details className="ow-improv">
                  <summary>Своё действие · d20</summary>
                  <p>
                    Мастер учитывает обстановку, класс и риск. Попробуйте отвлечь стража,
                    торговаться, разведать путь, спрятаться, помочь раненому или вдохновить друзей.
                  </p>
                  <label>
                    <input
                      type="checkbox"
                      checked={manual}
                      onChange={(e) => setManual(e.target.checked)}
                    />{' '}
                    Только бросок без последствий
                  </label>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (idea.trim())
                        void act(
                          manual
                            ? { type: 'check', text: idea.trim(), dc }
                            : { type: 'idea', text: idea.trim() },
                        ).then((ok) => {
                          if (ok) setIdea('');
                        });
                    }}
                  >
                    <input
                      aria-label="Своё действие"
                      placeholder="Например, отвлечь толпу песней"
                      maxLength={250}
                      required
                      value={idea}
                      onChange={(e) => setIdea(e.target.value)}
                    />
                    {manual && (
                      <select
                        aria-label="Сложность"
                        value={dc}
                        onChange={(e) => setDc(Number(e.target.value))}
                      >
                        <option value="8">Легко · 8</option>
                        <option value="12">Обычно · 12</option>
                        <option value="16">Сложно · 16</option>
                      </select>
                    )}
                    <button className="button" disabled={!idea.trim()}>
                      Бросить d20
                    </button>
                  </form>
                </details>
                {place ? (
                  <article className="ow-place">
                    <span className="eyebrow">
                      {place.kind === 'horror'
                        ? 'ХОРРОР'
                        : place.kind === 'detective'
                          ? 'ДЕТЕКТИВ'
                          : place.kind === 'main'
                            ? 'ОСНОВНАЯ ИСТОРИЯ'
                            : 'СВОБОДНОЕ ПУТЕШЕСТВИЕ'}
                    </span>
                    <h2>
                      {place.icon} {place.name}
                    </h2>
                    <p>
                      {place.id === 'inn' &&
                      room.flags.includes('main:started') &&
                      !room.flags.includes('trial:done')
                        ? 'Лев узнаёт мать, но она отводит взгляд. Судья утверждает, что признание Льва вернёт городу все воспоминания о войне.'
                        : place.id === localStory?.id && choice
                          ? stories[zone].outcomes[Number(choice.split(':')[1])]
                          : place.description}
                    </p>
                    {enemy && (
                      <p>
                        {techniques[me.classId].join(' · ')}. Повтор через 7,5 с. Парируйте удар,
                        чтобы отряд получил +4 урона на 3,4 с.
                      </p>
                    )}
                    {distance(me, place) > 2 ? (
                      <button
                        className="button primary"
                        onClick={() => {
                          setOverview(false);
                          showScene(undefined);
                          panelTo('');
                          setDestination({ x: place.x, y: place.y + 1 });
                        }}
                      >
                        Идти сюда · {Math.ceil(Math.hypot(me.x - place.x, me.y - place.y))} м
                      </button>
                    ) : (
                      <div className="ow-choices">
                        {choices(room, place.id).map((c) => (
                          <button
                            key={c.id}
                            onClick={() =>
                              void act({ type: 'interact', place: place.id, choice: c.id })
                            }
                          >
                            {c.id === 'buy' && me.discount
                              ? 'Купить зелье · ' +
                                (room.flags.includes('ending:rule') ? 1 : 5) +
                                ' золота'
                              : c.label}
                            <span>→</span>
                          </button>
                        ))}
                        {choices(room, place.id).length === 0 && (
                          <p>Эта история уже изменилась благодаря вашему отряду.</p>
                        )}
                      </div>
                    )}
                  </article>
                ) : (
                  <article className="ow-place">
                    <span className="eyebrow">ДОРОГА ЗОВЁТ</span>
                    <h2>Выберите свой путь</h2>
                    <p>
                      Идите куда хотите. Нажмите на символ места, чтобы узнать его историю. Для
                      взаимодействия подойдите ближе.
                    </p>
                  </article>
                )}
                {room.enemies
                  .filter((e) => distance(me, e) <= 5)
                  .map((e) => (
                    <button
                      className="button ow-attack"
                      key={e.id}
                      disabled={
                        Math.hypot(me.x - e.x, me.y - e.y) > (me.classId === 'mage' ? 4.5 : 1.8)
                      }
                      onClick={() => void act({ type: 'attack', target: e.id })}
                    >
                      ⚔ {e.name} · {e.hp} HP
                    </button>
                  ))}
                <div className="ow-choices">
                  {terrain(cell(me).x, cell(me).y) === 'forest' &&
                    !room.flags.includes(`herbs:${cell(me).x},${cell(me).y}`) && (
                      <button onClick={() => void act({ type: 'forage' })}>
                        Собрать травы и сварить зелье
                      </button>
                    )}
                  {room.players
                    .filter((a) => a.id !== me.id && distance(a, me) <= 1)
                    .map((a) => (
                      <button
                        key={a.id}
                        disabled={!me.potions}
                        onClick={() => void act({ type: 'aid', target: a.id })}
                      >
                        Передать зелье · {a.name}
                      </button>
                    ))}
                </div>
                <div className="ow-choices">
                  {room.hearth ? (
                    distance(me, room.hearth) <= 2 ? (
                      <>
                        <button onClick={() => void act({ type: 'campfire', mode: 'rest' })}>
                          Отдохнуть вместе у огня
                        </button>
                        <button onClick={() => void act({ type: 'campfire', mode: 'pack' })}>
                          Потушить костёр
                        </button>
                      </>
                    ) : (
                      <small>
                        Костёр отряда · {regions[regionOf(room.hearth)].name} ·{' '}
                        {room.hearth.x % STRIDE}, {room.hearth.y}
                      </small>
                    )
                  ) : (
                    <button
                      disabled={!me.timber || combat || !!currentHouse}
                      onClick={() => void act({ type: 'campfire', mode: 'build' })}
                    >
                      Развести костёр · Хворост ×{me.timber ?? 0}
                    </button>
                  )}
                  {!me.timber && !room.hearth && (
                    <small>Соберите травы в лесу, чтобы найти хворост.</small>
                  )}
                </div>

                <h3 className="ow-section-title">{region.name}</h3>
                <div className="ow-destinations">
                  {localPlaces.map((p) => (
                    <button
                      className={place?.id === p.id ? 'selected' : ''}
                      key={p.id}
                      onClick={() => {
                        panelTo('nearby');
                        setSelected(p.id);
                        document.querySelector('.ow-sidebar-content')?.scrollTo(0, 0);
                      }}
                    >
                      <span>
                        {p.icon} {p.name}
                      </span>
                      <small>{Math.ceil(Math.hypot(me.x - p.x, me.y - p.y))} м</small>
                    </button>
                  ))}
                </div>
              </>
            ) : tab === 'quests' ? (
              <>
                <p className="ow-hint">
                  {zone > 0 && (
                    <strong>
                      {region.name} ·{' '}
                      {choice
                        ? stories[zone].outcomes[Number(choice.split(':')[1])]
                        : stories[zone].question}{' '}
                      Остальные истории продолжаются в Вейре.{' '}
                    </strong>
                  )}
                  Истории общие для отряда. Решение одного героя меняет мир для всех. Любой сюжет
                  можно отложить.
                </p>
                <History room={room.id} latest={room.log.at(-1)?.id} />
                {questJournal(room).map((q, i) => (
                  <article className="ow-quest" key={q.title}>
                    <span className="eyebrow">
                      {q.genre} {q.done ? '· ЗАВЕРШЕНО' : ''}
                    </span>
                    <h2>{q.title}</h2>
                    <p>{q.text}</p>
                    {!q.done && (
                      <button
                        className="button"
                        onClick={() => {
                          track(i);
                          setTab('nearby');
                          setSelected('');
                        }}
                      >
                        Отслеживать
                      </button>
                    )}
                  </article>
                ))}
              </>
            ) : (
              <>
                <p className="ow-hint">
                  Передайте друзьям код {room.code}. Каждый управляет своим героем. Прогресс
                  сохраняется автоматически.
                </p>
                {room.players.map((p, i) => (
                  <article className="ow-party" key={p.id}>
                    <span style={{ color: COLORS[i] }}>●</span>
                    <div>
                      <strong>
                        {p.name}
                        {p.id === me.id ? ' · вы' : ''}
                      </strong>
                      <small>
                        {CLASSES[p.classId]} · {p.hp}/{p.maxHp} HP · {regions[regionOf(p)].name} ·{' '}
                        {Math.round(p.x % STRIDE)}, {Math.round(p.y)}
                      </small>
                    </div>
                    {me.id === room.host && me.id !== p.id && (
                      <button
                        className="button"
                        onClick={async () => {
                          try {
                            const status = desktop
                              ? { publicUrl: await desktop.action('host') }
                              : await api<{ publicUrl?: string }>('/status');
                            const { key } = await post<{ key: string }>(
                              `/rooms/${room.id}/return-link`,
                              { player: p.id },
                            );
                            const link = (status.publicUrl || location.origin) + '/#claim=' + key;
                            if (desktop) {
                              await navigator.clipboard.writeText(link);
                              setError(
                                'Личная ссылка для ' + p.name + ' скопирована. Действует 10 минут.',
                              );
                            } else
                              window.prompt(
                                'Личная ссылка для ' +
                                  p.name +
                                  ' · действует 10 минут. Получатель заберёт управление героем.',
                                link,
                              );
                          } catch (e) {
                            setError((e as Error).message);
                          }
                        }}
                      >
                        Вернуть героя
                      </button>
                    )}
                  </article>
                ))}
              </>
            )}
          </div>
          <section className="ow-log">
            <h3>Летопись отряда</h3>
            <div className="ow-log-lines" aria-live="polite">
              {room.log
                .slice(-5)
                .reverse()
                .map((l) => (
                  <p key={l.id}>{l.text}</p>
                ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (chat.trim()) {
                  void act({ type: 'chat', text: chat.trim() }).then((ok) => {
                    if (ok) setChat('');
                  });
                }
              }}
            >
              <input
                aria-label="Сообщение отряду"
                placeholder="Сказать отряду…"
                value={chat}
                maxLength={250}
                onChange={(e) => setChat(e.target.value)}
              />
              <button aria-label="Отправить">↑</button>
            </form>
          </section>
        </aside>
      </div>
    </main>
  );
}
