import { useState, useEffect } from 'react';
import { api } from '../lib/api';

export function History({ room, latest }: { room: string; latest: string | undefined }) {
  const [query, search] = useState(''),
    [category, filter] = useState(''),
    [opened, toggle] = useState(false);
  const [pages, go] = useState<number[]>([]);
  const [rows, show] = useState<{ version: number; entry: string }[]>([]);
  const [failed, fail] = useState(false);
  useEffect(() => {
    if (!opened) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ q: query, category });
    if (pages.length) params.set('before', String(pages.at(-1)));
    const timer = setTimeout(() => {
      void api<typeof rows>('/rooms/' + room + '/history?' + params, { signal: controller.signal })
        .then((lines) => {
          show(lines);
          fail(false);
        })
        .catch(() => {
          if (!controller.signal.aborted) fail(true);
        });
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [room, latest, query, category, opened, pages]);
  return (
    <details className="ow-improv" onToggle={(e) => toggle(e.currentTarget.open)}>
      <summary>Хроника решений и диалогов</summary>
      <input
        aria-label="Искать в хронике"
        placeholder="Точное слово или фраза"
        maxLength={80}
        value={query}
        onChange={(e) => {
          search(e.target.value);
          go([]);
        }}
      />
      <select
        aria-label="Тип записи"
        value={category}
        onChange={(e) => {
          filter(e.target.value);
          go([]);
        }}
      >
        <option value="">Все записи</option>
        <option value="interact">Диалоги и решения</option>
        <option value="travel">Путешествия</option>
        <option value="idea">Замыслы</option>
      </select>
      {failed ? (
        <p>Хроника недоступна</p>
      ) : rows.length === 0 ? (
        <p>Записей пока нет</p>
      ) : (
        rows.slice(0, 50).map((row) => <p key={row.version}>{row.entry}</p>)
      )}
      {pages.length > 0 && (
        <button className="button" onClick={() => go(pages.slice(0, -1))}>
          Новее
        </button>
      )}
      {rows.length > 50 && (
        <button className="button" onClick={() => go([...pages, rows[49].version])}>
          Раньше
        </button>
      )}
    </details>
  );
}
