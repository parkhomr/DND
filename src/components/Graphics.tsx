import { useState } from 'react';
const presets = [
  {
    name: 'Низкое',
    scale: 65,
    range: 16,
    grass: 25,
    shadows: false,
    aa: false,
    particles: false,
    fps: 30,
  },
  {
    name: 'Среднее',
    scale: 85,
    range: 21,
    grass: 60,
    shadows: false,
    aa: true,
    particles: true,
    fps: 60,
  },
  {
    name: 'Высокое',
    scale: 100,
    range: 24,
    grass: 90,
    shadows: true,
    aa: true,
    particles: true,
    fps: 60,
  },
  {
    name: 'Ультра',
    scale: 120,
    range: 36,
    grass: 100,
    shadows: true,
    aa: true,
    particles: true,
    fps: 120,
  },
];
export type GraphicsSettings = (typeof presets)[number];
export function readGraphics(): GraphicsSettings {
  const fallback = presets[2];
  try {
    const raw = JSON.parse(localStorage.getItem('veyr.graphics') || 'null');
    if (
      raw &&
      [30, 60, 90, 120].includes(raw.fps) &&
      raw.scale >= 50 &&
      raw.scale <= 120 &&
      raw.grass >= 0 &&
      raw.grass <= 100 &&
      Number.isInteger(raw.range) &&
      raw.range >= 16 &&
      raw.range <= 36
    )
      return raw;
  } catch {}
  return fallback;
}
export function Graphics({ apply }: { apply: (g: GraphicsSettings) => void }) {
  const [g, set] = useState(readGraphics);
  const patch = (values: Partial<GraphicsSettings>) => set({ ...g, ...values, name: 'Свои' });
  return (
    <details className="graphics">
      <summary>Графика · {g.name}</summary>
      <label>
        Качество
        <select
          value={g.name}
          onChange={(e) => set(presets.find((p) => p.name === e.target.value) ?? g)}
        >
          {presets.map((p) => (
            <option key={p.name}>{p.name}</option>
          ))}
          <option disabled>Свои</option>
        </select>
      </label>
      {(
        [
          ['scale', 'Разрешение, %', 50, 120],
          ['range', 'Дальность, м', 16, 36],
          ['grass', 'Трава, %', 0, 100],
        ] as const
      ).map(([key, name, min, max]) => (
        <label key={key}>
          {name} · {g[key]}
          <input
            type="range"
            min={min}
            max={max}
            value={g[key]}
            onChange={(e) => patch({ [key]: Number(e.target.value) })}
          />
        </label>
      ))}
      {(
        [
          ['aa', 'Сглаживание'],
          ['shadows', 'Тени'],
          ['particles', 'Погодные эффекты'],
        ] as const
      ).map(([key, name]) => (
        <label key={key}>
          {name}
          <input
            type="checkbox"
            checked={g[key]}
            onChange={(e) => patch({ [key]: e.target.checked })}
          />
        </label>
      ))}
      <label>
        Лимит кадров
        <select value={g.fps} onChange={(e) => patch({ fps: Number(e.target.value) })}>
          {[30, 60, 90, 120].map((f) => (
            <option key={f}>{f}</option>
          ))}
        </select>
      </label>
      <button
        className="button primary"
        onClick={() => {
          localStorage.setItem('veyr.graphics', JSON.stringify(g));
          apply(g);
        }}
      >
        Применить
      </button>
    </details>
  );
}
