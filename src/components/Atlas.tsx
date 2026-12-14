import { useEffect, useRef } from 'react';
import { regions, regionOf, STRIDE, stop, stories } from '../lib/regions';
import { terrain, distance, PLACES, type RoomView, type Explorer } from '../lib/overworld';

function Chart({ index }: { index: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current!.getContext('2d')!,
      region = regions[index];
    const palette = {
      grass: region.land,
      road: region.road,
      forest: region.rock,
      rock: region.rock,
      water: region.water,
    };
    for (let x = 0; x < 64; x++)
      for (let y = 0; y < 44; y++) {
        const kind = terrain(x + index * STRIDE, y);
        ctx.fillStyle = '#' + palette[kind].toString(16).padStart(6, '0');
        ctx.fillRect(x * 4, y * 4, 4, 4);
        if (kind === 'rock') {
          ctx.fillStyle = '#0004';
          ctx.fillRect(x * 4, y * 4, 4, 4);
        }
      }
    for (const place of PLACES.filter((p) => regionOf(p) === index)) {
      ctx.fillStyle = '#fff3ca';
      ctx.strokeStyle = '#281d18';
      ctx.beginPath();
      ctx.arc((place.x % STRIDE) * 4 + 2, place.y * 4 + 2, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }, [index]);
  return <canvas width={256} height={176} ref={ref} />;
}

export function Atlas({
  room,
  me,
  close,
  travel,
  returnToCoach,
}: {
  room: RoomView;
  me: Explorer;
  close: () => void;
  travel: (i: number) => void;
  returnToCoach: () => void;
}) {
  const modal = useRef<HTMLDialogElement>(null),
    here = regionOf(me);
  const ready = distance(me, stop(here)) <= 2;
  useEffect(() => {
    const d = modal.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog ref={modal} className="atlas" onCancel={close} aria-label="Атлас миров">
      <header>
        <div>
          <div className="eyebrow">КАРАВАННЫЕ ПУТИ</div>
          <h2>Атлас земель</h2>
        </div>
        <button onClick={close} aria-label="Закрыть атлас">
          ×
        </button>
      </header>
      {ready ? (
        <p>Выберите край. Каждый путешественник едет самостоятельно.</p>
      ) : (
        <button className="button primary" onClick={returnToCoach}>
          Вернуться к повозке · {Math.ceil(distance(me, stop(here)))} м
        </button>
      )}
      <section>
        {regions.map((r, i) => {
          const travelers = room.players.filter((p) => regionOf(p) === i);
          const choice = room.flags.find((f) => f.startsWith('site' + i + ':'));
          return (
            <button
              className={i === here ? 'current' : ''}
              key={i}
              disabled={!ready || i === here}
              onClick={() => travel(i)}
            >
              <Chart index={i} />
              <span>{i === here ? 'Вы здесь' : r.weather}</span>
              <strong>{r.name}</strong>
              <p>{choice ? stories[i].outcomes[Number(choice.split(':')[1])] : r.summary}</p>
              <small>
                {travelers.length
                  ? travelers.map((h) => h.name).join(' · ')
                  : ready
                    ? 'Отправиться →'
                    : 'Отправление от повозки'}
              </small>
            </button>
          );
        })}
      </section>
    </dialog>
  );
}
