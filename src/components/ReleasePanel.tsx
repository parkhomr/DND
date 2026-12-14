import { useEffect, useState } from 'react';
import { ArrowDownToLine, Check, RefreshCw, X } from 'lucide-react';
import type { UpdateState } from '../lib/protocol';
import './desktop.css';

const labels = {
  idle: 'Служба обновлений',
  checking: 'Ищем обновления…',
  current: 'Установлена последняя версия',
  downloading: 'Загружаем обновление',
  ready: 'Обновление готово',
  installing: 'Сохраняем мир и перезапускаем игру…',
  error: 'Не удалось обновить игру',
  development: 'Сборка без автообновлений',
};
export function ReleasePanel() {
  const [state, set] = useState<UpdateState>(),
    [expanded, open] = useState(false),
    [compact, minimize] = useState(false);
  const bridge = window.realms!;
  useEffect(() => {
    void bridge.status().then(set);
    return bridge.updates(set);
  }, [bridge]);
  if (!state) return null;
  const { phase, percent, version, next, blocked, hosting, deferred } = state;
  const ready = phase === 'ready',
    busy = phase === 'downloading' || phase === 'checking';
  const reveal =
    expanded ||
    (ready && !blocked && !deferred) ||
    (!compact && ['downloading', 'installing'].includes(phase));
  const Icon = busy ? RefreshCw : phase === 'current' ? Check : ArrowDownToLine;
  return (
    <div className="release-widget" data-phase={phase}>
      <button
        className="release-badge"
        aria-label="Обновления игры"
        onClick={() => {
          open(!reveal);
          minimize(true);
        }}
      >
        <Icon size={14} />{' '}
        {phase === 'downloading'
          ? Math.floor(percent ?? 0) + '%'
          : ready
            ? 'Обновление'
            : hosting
              ? 'Сервер открыт'
              : 'v' + version}
      </button>
      {reveal && (
        <section aria-live="polite">
          <button
            aria-label="Свернуть"
            className="release-close"
            onClick={() => {
              open(false);
              minimize(true);
              if (ready && !blocked) void bridge.action('later');
            }}
          >
            <X size={17} />
          </button>
          <small>
            ЖИВЫЕ МИРЫ　·　{version}
            {next && ' → ' + next}
          </small>
          <h2>{labels[phase]}</h2>
          {phase === 'downloading' && (
            <>
              <progress max={100} value={percent ?? 0} />
              <p>
                {Math.floor(percent ?? 0)}%　
                {state.total
                  ? ((state.bytes ?? 0) / 1048576).toFixed(1) +
                    ' из ' +
                    (state.total / 1048576).toFixed(1) +
                    ' МБ'
                  : ''}
              </p>
            </>
          )}
          {phase === 'error' && (
            <p>
              Проверьте подключение и доступность выпуска. Можно продолжить игру на текущей версии.
            </p>
          )}
          {ready && (
            <p>
              {blocked
                ? 'Игра продолжится без перерыва. Для установки выйдите в меню и завершите открытый сервер.'
                : deferred
                  ? 'Установка отложена до следующего запуска.'
                  : 'Игра автоматически перезапустится через 15 секунд. Перед установкой будет создана резервная копия.'}
            </p>
          )}
          {ready && !blocked && (
            <>
              <button className="button primary" onClick={() => void bridge.action('install')}>
                Перезапустить сейчас
              </button>
              <button
                className="button"
                onClick={() => {
                  void bridge.action('later');
                  open(false);
                }}
              >
                Позже
              </button>
            </>
          )}
          {!busy && !ready && phase !== 'installing' && phase !== 'development' && (
            <button className="button" onClick={() => void bridge.action('check')}>
              Проверить обновления
            </button>
          )}
          {hosting && (
            <button
              className="button"
              onClick={() => {
                if (confirm('Закрыть сервер и отключить друзей? Прогресс сохранён.'))
                  void bridge.action('stop');
              }}
            >
              Завершить сервер
            </button>
          )}
        </section>
      )}
    </div>
  );
}
