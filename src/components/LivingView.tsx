import { useState } from 'react';
import type { ActionPlan, Primitive, Skill } from '../lib/living-types';
import { SKILL_NAMES } from '../lib/living-types';
import type { Command, PublicCampaign } from '../lib/types';
import { locationFor, npcsAt, knownObjects } from '../lib/world';
import { NPCS } from '../lib/content';
import { gameTime } from '../lib/i18n';
import { Icon } from './Icons';
import { Portrait } from './Portrait';
const action = (label: string, primitives: Primitive[]): Command => ({
  type: 'plan',
  plan: { title: label, steps: [{ label, primitives }] },
});
const check = (label: string, skill: Skill, target: string, effect: Primitive) =>
  action(label, [{ type: 'check', skill, target }, effect]);
interface Props {
  campaign: PublicCampaign;
  onCommand: (command: Command) => void;
  busy: boolean;
}
export function PlanQueue({ campaign, onCommand, busy }: Props) {
  const pending = campaign.world.living?.pending;
  if (!pending) return null;
  return (
    <div className="plan-queue">
      <div className="plan-symbol">
        <Icon name="feather" size={21} />
      </div>
      <div>
        <span className="eyebrow">
          ВАШ ЗАМЫСЕЛ · ЭТАП {pending.index + 1} ИЗ {pending.plan.steps.length}
        </span>
        <strong>{pending.plan.title}</strong>
        <p>
          {pending.plan.steps[pending.index].label}
          {pending.attempts ? ` · попыток: ${pending.attempts}/3` : ''}
        </p>
      </div>
      <button
        className="button primary"
        disabled={busy || !!campaign.combat}
        onClick={() => onCommand({ type: 'continue' })}
      >
        <Icon name="arrow" size={15} />
        Продолжить этап
      </button>
      <button
        className="text-button"
        disabled={busy}
        onClick={() => onCommand({ type: 'cancelPlan' })}
      >
        Отменить
      </button>
    </div>
  );
}
export function AdventureBoard({ campaign, onCommand, busy }: Props) {
  const adventures = campaign.world.living?.adventures ?? [];
  return (
    <section className="adventure-board">
      <div className="section-heading">
        <h2>
          <Icon name="scroll" size={21} />
          Возможности живого мира
        </h2>
        <button
          className="button quiet"
          disabled={busy || !!campaign.combat}
          onClick={() =>
            onCommand(
              action('Узнать слухи', [
                { type: 'adventure', target: 'rumor', operation: 'discover' },
              ]),
            )
          }
        >
          <Icon name="talk" size={15} />
          Узнать слухи
        </button>
      </div>
      {!adventures.length ? (
        <div className="rumor-empty">
          <Icon name="feather" />
          <p>
            За столами говорят не только о колоколе. Спросите, кому нужна помощь: новые дела не
            привязаны к главной истории.
          </p>
        </div>
      ) : (
        <div className="adventure-grid">
          {[...adventures].reverse().map((a) => {
            const active = ['offered', 'active'].includes(a.status);
            const next =
              a.phase === 0
                ? `Свидетельство: ${campaign.world.living?.objects[a.clues[0]]?.label ?? 'проверьте следы на месте'} · ${locationFor(campaign, campaign.world.living?.objects[a.clues[0]]?.location ?? a.location).name}`
                : a.phase === 1
                  ? `Решите препятствие: ${NPCS[a.target]?.name ?? locationFor(campaign, a.location).name}. Подойдут переговоры, скрытность, помощь или бой.`
                  : `Обсудите итог с ${NPCS[a.giver].name}.`;
            return (
              <article key={a.id} className={`adventure-card ${a.status}`}>
                <div className="adventure-meta">
                  <span>
                    {
                      {
                        investigation: 'Расследование',
                        diplomacy: 'Дипломатия',
                        heist: 'Тайная операция',
                        defense: 'Защита',
                        exploration: 'Исследование',
                        trade: 'Торговля',
                      }[a.kind]
                    }
                  </span>
                  <span>
                    {
                      {
                        offered: 'Возможность',
                        active: 'В пути',
                        completed: 'Решено',
                        failed: 'Не удалось',
                        abandoned: 'Оставлено',
                      }[a.status]
                    }
                  </span>
                </div>
                <h3>{a.title}</h3>
                <p>{a.premise}</p>
                {active && (
                  <div className="adventure-next">
                    <Icon name="compass" size={15} />
                    <span>{next}</span>
                  </div>
                )}
                <div className="adventure-progress">
                  {[0, 1, 2].map((i) => (
                    <span
                      className={
                        a.phase > i
                          ? 'complete'
                          : a.phase === i && a.status === 'active'
                            ? 'current'
                            : ''
                      }
                      key={i}
                    >
                      {a.phase > i ? <Icon name="check" size={11} /> : i + 1}
                    </span>
                  ))}
                  <small>
                    {a.reward} монет · {a.rewardXp} опыта
                    {active
                      ? ` · осталось ${Math.max(0, Math.ceil((a.deadline - campaign.world.tick) / 60))} ч.`
                      : ''}
                  </small>
                </div>
                <div className="adventure-buttons">
                  {a.status === 'offered' && (
                    <button
                      className="button primary"
                      disabled={busy || !!campaign.combat}
                      onClick={() =>
                        onCommand(
                          action('Принять дело', [
                            { type: 'adventure', target: a.id, operation: 'accept' },
                          ]),
                        )
                      }
                    >
                      Принять дело
                    </button>
                  )}
                  {a.status === 'active' && a.phase === 2 && (
                    <button
                      className="button primary"
                      disabled={busy || !!campaign.combat}
                      onClick={() =>
                        onCommand(
                          action('Обсудить итог', [
                            { type: 'adventure', target: a.id, operation: 'resolve' },
                          ]),
                        )
                      }
                    >
                      Обсудить итог
                    </button>
                  )}
                  {active && (
                    <button
                      className="button quiet"
                      disabled={busy || !!campaign.combat}
                      onClick={() =>
                        onCommand(
                          action('Оставить дело', [
                            { type: 'adventure', target: a.id, operation: 'abandon' },
                          ]),
                        )
                      }
                    >
                      Оставить
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
export function LivingView({ campaign, onCommand, busy }: Props) {
  const [tab, setTab] = useState('scene');
  const l = campaign.world.living;
  if (!l) return null;
  const loc = locationFor(campaign);
  const disabled = busy || !!campaign.combat || !!l.pending;
  const condition = (
    id: 'disguised' | 'hidden' | 'prepared' | 'forged',
    skill: Skill,
    label: string,
  ) =>
    onCommand(
      check(label, skill, 'hero', {
        type: 'condition',
        target: 'hero',
        condition: id,
        operation: 'apply',
      }),
    );
  return (
    <div className="content-page living-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow gold">ХРОНИКИ ПОВСЕДНЕВНЫХ ЧУДЕС</div>
          <h1>Живой мир</h1>
          <p>У каждого здесь свои дела. Ваши поступки могут стать их частью.</p>
        </div>
        <div className="calendar-seal">
          <Icon name="moon" size={23} />
          <b>{gameTime(campaign.world.tick)}</b>
          <span>День {campaign.world.day}</span>
        </div>
      </div>
      <PlanQueue campaign={campaign} onCommand={onCommand} busy={busy} />
      <nav className="living-tabs" aria-label="Живой мир">
        {[
          ['scene', 'Вокруг', 'eye'],
          ['adventures', 'Новые дела', 'book'],
          ['people', 'Люди', 'users'],
          ['factions', 'Фракции', 'crown'],
          ['business', 'Ваше дело', 'coins'],
        ].map(([id, label, icon]) => (
          <button key={id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>
            <Icon name={icon} size={16} />
            {label}
          </button>
        ))}
      </nav>
      {tab === 'scene' && (
        <>
          <div className="living-location">
            <Icon name="compass" size={18} />
            <div>
              <h2>{loc.name}</h2>
              <p>
                Состояния объектов сохраняются. Взлом требует инструменты; подготовка и ремонт
                расходуют материалы.
              </p>
            </div>
          </div>
          <div className="preparation-bar">
            <span className="eyebrow">ПОДГОТОВКА</span>
            <button
              disabled={disabled}
              onClick={() => condition('hidden', 'stealth', 'Выбрать скрытый путь')}
            >
              <Icon name="foot" size={15} />
              Скрытность
            </button>
            <button
              disabled={disabled}
              onClick={() => condition('disguised', 'deceive', 'Подготовить маскировку')}
            >
              <Icon name="user" size={15} />
              Маскировка
            </button>
            <button
              disabled={disabled || !campaign.hero.inventory.paper}
              onClick={() => condition('forged', 'craft', 'Изготовить подложную грамоту')}
            >
              <Icon name="scroll" size={15} />
              Подложная грамота <small>1 бумага</small>
            </button>
            <button
              disabled={disabled || !campaign.hero.inventory.rope}
              onClick={() => condition('prepared', 'craft', 'Подготовить ловушку')}
            >
              <Icon name="key" size={15} />
              Ловушка <small>1 верёвка</small>
            </button>
          </div>
          {l.conditions.length > 0 && (
            <div className="living-conditions">
              {l.conditions
                .filter((s) => s.charges > 0)
                .map((s, i) => (
                  <span key={s.id + i}>
                    {{
                      hidden: 'Скрытый путь',
                      disguised: 'Маскировка',
                      prepared: 'Засада',
                      forged: 'Подложная грамота',
                      warded: 'Оберег',
                      combat_hidden: 'Тень',
                    }[s.id as 'hidden'] ?? s.id}{' '}
                    · {Math.max(0, s.expires - campaign.world.tick)} мин.
                  </span>
                ))}
            </div>
          )}
          <div className="scene-object-grid">
            {knownObjects(campaign)
              .filter(
                (o) =>
                  !(
                    o.kind === 'clue' &&
                    o.id.includes(':evidence-') &&
                    o.used &&
                    !l.adventures.some((a) => a.status === 'active' && a.clues.includes(o.id))
                  ),
              )
              .map((o) => (
                <article
                  className={`object-card ${o.destroyed ? 'destroyed-object' : ''}`}
                  key={o.id}
                >
                  <div className="object-title">
                    <Icon
                      name={
                        o.kind === 'clue'
                          ? 'scroll'
                          : o.kind === 'property'
                            ? 'home'
                            : o.kind === 'bridge'
                              ? 'foot'
                              : o.kind === 'passage'
                                ? 'door'
                                : o.locked
                                  ? 'lock'
                                  : 'package'
                      }
                      size={26}
                    />
                    <div>
                      <h3>{o.label}</h3>
                      <small>
                        {o.destroyed
                          ? 'Разрушено'
                          : o.locked
                            ? 'Заперто'
                            : o.opened
                              ? 'Открыто'
                              : 'Можно исследовать'}
                        {o.kind === 'property' ? ` · ${o.price} монет` : ''}
                      </small>
                    </div>
                    <Icon name={o.opened || o.used ? 'check' : 'search'} size={15} />
                  </div>
                  {o.clue && <p className="revealed-clue">{o.clue}</p>}
                  <div className="object-actions">
                    <button
                      disabled={disabled}
                      onClick={() =>
                        onCommand(
                          check('Изучить ' + o.label, 'observe', o.id, {
                            type: 'object',
                            target: o.id,
                            operation: 'inspect',
                          }),
                        )
                      }
                    >
                      Исследовать
                    </button>
                    {o.locked && !o.destroyed && (
                      <button
                        disabled={disabled || !campaign.hero.inventory.tools}
                        onClick={() =>
                          onCommand(
                            check('Вскрыть ' + o.label, 'craft', o.id, {
                              type: 'object',
                              target: o.id,
                              operation: 'unlock',
                            }),
                          )
                        }
                      >
                        Взломать
                      </button>
                    )}
                    {!['clue', 'property', 'bridge', 'trap'].includes(o.kind) && !o.destroyed && (
                      <button
                        disabled={disabled || o.locked}
                        onClick={() =>
                          onCommand(
                            o.id.endsWith(':explore')
                              ? check('Разведать новый путь', 'survival', o.id, {
                                  type: 'object',
                                  target: o.id,
                                  operation: 'open',
                                })
                              : action('Открыть ' + o.label, [
                                  { type: 'object', target: o.id, operation: 'open' },
                                ]),
                          )
                        }
                      >
                        {o.id.endsWith(':explore') ? 'Разведать путь' : 'Открыть'}
                      </button>
                    )}
                    {o.trap && !o.destroyed && (
                      <button
                        disabled={disabled || !campaign.hero.inventory.tools}
                        onClick={() =>
                          onCommand(
                            check('Обезвредить ловушку', 'craft', o.id, {
                              type: 'object',
                              target: o.id,
                              operation: 'disarm',
                            }),
                          )
                        }
                      >
                        Обезвредить
                      </button>
                    )}
                    {o.kind === 'bridge' && o.destroyed && (
                      <button
                        disabled={disabled || !campaign.hero.inventory.rope}
                        onClick={() =>
                          onCommand(
                            check('Починить мост', 'craft', o.id, {
                              type: 'object',
                              target: o.id,
                              operation: 'repair',
                            }),
                          )
                        }
                      >
                        Починить
                      </button>
                    )}
                    {o.kind === 'bridge' && !o.destroyed && (
                      <button
                        disabled={disabled}
                        onClick={() =>
                          onCommand(
                            check('Разрушить мост', 'athletics', o.id, {
                              type: 'object',
                              target: o.id,
                              operation: 'destroy',
                            }),
                          )
                        }
                      >
                        Разрушить
                      </button>
                    )}
                  </div>
                </article>
              ))}
          </div>
        </>
      )}
      {tab === 'adventures' && (
        <AdventureBoard campaign={campaign} onCommand={onCommand} busy={busy} />
      )}
      {tab === 'people' && (
        <div className="people-grid">
          {npcsAt(campaign).map((id) => {
            const n = l.npcs[id];
            return (
              <article className="living-npc" key={id}>
                <div className="npc-person">
                  <Portrait index={NPCS[id].portrait} />
                  <div>
                    <h2>{NPCS[id].name}</h2>
                    <small>{n.occupation}</small>
                    <p>{n.goal}</p>
                  </div>
                </div>
                <div className="npc-meters">
                  {[
                    ['Доверие', n.trust],
                    ['Страх', n.fear],
                    ['Верность', n.loyalty],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <span>
                        {label}
                        <b>{value}</b>
                      </span>
                      <i>
                        <em style={{ width: `${value}%` }} />
                      </i>
                    </div>
                  ))}
                </div>
                <div className="npc-actions">
                  <button
                    className="button"
                    disabled={busy || !!campaign.combat}
                    onClick={() =>
                      onCommand({
                        type: 'intent',
                        intent: { kind: 'talk', target: id, detail: '' },
                      })
                    }
                  >
                    Поговорить
                  </button>
                  <button
                    className="button"
                    disabled={disabled}
                    onClick={() =>
                      onCommand(
                        check('Договориться с ' + NPCS[id].name, 'persuade', id, {
                          type: 'relationship',
                          target: id,
                          approach: 'bargain',
                        }),
                      )
                    }
                  >
                    Договориться
                  </button>
                  {['jasen', 'oren'].includes(id) && (
                    <button
                      className="button primary"
                      disabled={disabled || (!n.hired && campaign.hero.gold < n.wage)}
                      onClick={() =>
                        onCommand(
                          action(n.hired ? 'Отпустить спутника' : 'Нанять спутника', [
                            {
                              type: 'recruit',
                              target: id,
                              operation: n.hired ? 'dismiss' : 'hire',
                            },
                          ]),
                        )
                      }
                    >
                      {n.hired ? 'Отпустить' : `Нанять · ${n.wage}/сутки`}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
          {!npcsAt(campaign).length && (
            <div className="empty-state">
              <Icon name="users" size={35} />
              <h3>Здесь сейчас никого нет</h3>
              <p>Распорядок дня и ваши поступки меняют, кого можно встретить.</p>
            </div>
          )}
        </div>
      )}
      {tab === 'factions' && (
        <div className="faction-living-grid">
          {campaign.world.factions.map((f) => {
            const state = l.factions[f.id];
            const present = state.territory.includes(campaign.world.location);
            return (
              <article className="faction-operation" key={f.id}>
                <div className="eyebrow">
                  {present ? 'ВЫ НА ТЕРРИТОРИИ ФРАКЦИИ' : 'ФРАКЦИЯ ВЕЙРА'}
                </div>
                <h2>{f.name}</h2>
                <p>{f.goal}</p>
                <div className="faction-resources">
                  <span>
                    <Icon name="coins" size={14} />
                    {state.gold}
                  </span>
                  <span>
                    <Icon name="package" size={14} />
                    {state.supplies} снабжения
                  </span>
                  <span>Влияние {f.progress}%</span>
                </div>
                <p className="faction-conflict">{state.conflict}</p>
                <small>
                  Следующая операция через {Math.max(0, state.operation.at - campaign.world.tick)}{' '}
                  мин.
                </small>
                <div className="object-actions">
                  <button
                    disabled={disabled || !present || campaign.hero.gold < 10}
                    onClick={() =>
                      onCommand(
                        action('Поддержать снабжение', [
                          { type: 'faction', target: f.id, operation: 'support' },
                        ]),
                      )
                    }
                  >
                    Поддержать · 10 монет
                  </button>
                  <button
                    disabled={disabled || !present}
                    onClick={() =>
                      onCommand(
                        check('Переговоры с фракцией', 'persuade', f.id, {
                          type: 'faction',
                          target: f.id,
                          operation: 'negotiate',
                        }),
                      )
                    }
                  >
                    Переговоры
                  </button>
                  <button
                    disabled={disabled || !present}
                    onClick={() =>
                      onCommand(
                        check('Саботировать операцию', 'stealth', f.id, {
                          type: 'faction',
                          target: f.id,
                          operation: 'sabotage',
                        }),
                      )
                    }
                  >
                    Саботаж
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
      {tab === 'business' && (
        <>
          <div className="economy-summary">
            <Icon name="coins" size={27} />
            <div>
              <h2>{campaign.hero.gold} монет</h2>
              <p>
                Снабжение рынка:{' '}
                {l.market.disruption
                  ? 'перебои повышают цены и расходы'
                  : 'поставки идут по расписанию'}
                . Доходы и жалованье учитываются по игровому времени.
              </p>
            </div>
          </div>
          <div className="business-grid">
            {Object.values(l.objects)
              .filter((o) => o.kind === 'property' && o.location === campaign.world.location)
              .map((o) => {
                const p = l.properties[o.id];
                const owns = p?.owner === 'hero';
                return (
                  <article className="object-card" key={o.id}>
                    <Icon name="home" size={30} />
                    <h2>{o.label}</h2>
                    <p>
                      {owns
                        ? `Ваше дело · уровень ${p.level}${p.rentUntil ? ` · аренда ещё ${Math.max(0, Math.ceil((p.rentUntil - campaign.world.tick) / 60))} ч.` : ''}. Следующий расчёт через ${Math.max(0, p.nextIncome - campaign.world.tick)} мин.`
                        : `Покупка — ${o.price} монет. Аренда — 8 монет на сутки. Улучшения повышают доход.`}
                    </p>
                    <div className="object-actions">
                      {owns ? (
                        <button
                          disabled={disabled || p.level >= 3 || campaign.hero.gold < 35 * p.level}
                          onClick={() =>
                            onCommand(
                              action('Улучшить дело', [
                                { type: 'property', target: o.id, operation: 'upgrade' },
                              ]),
                            )
                          }
                        >
                          Улучшить · {35 * p.level}
                        </button>
                      ) : (
                        <>
                          <button
                            disabled={disabled || campaign.hero.gold < 8}
                            onClick={() =>
                              onCommand(
                                action('Арендовать помещение', [
                                  { type: 'property', target: o.id, operation: 'rent' },
                                ]),
                              )
                            }
                          >
                            Арендовать · 8
                          </button>
                          <button
                            disabled={disabled || campaign.hero.gold < o.price}
                            onClick={() =>
                              onCommand(
                                action('Купить помещение', [
                                  { type: 'property', target: o.id, operation: 'buy' },
                                ]),
                              )
                            }
                          >
                            Купить · {o.price}
                          </button>
                          {o.id.startsWith('site:') && (
                            <button
                              disabled={
                                disabled ||
                                !campaign.hero.inventory.rations ||
                                campaign.hero.gold < o.price
                              }
                              onClick={() =>
                                onCommand(
                                  action('Основать поселение', [
                                    { type: 'property', target: o.id, operation: 'found' },
                                  ]),
                                )
                              }
                            >
                              Основать лагерь
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </article>
                );
              })}
          </div>
          <div className="business-ledger">
            <h2>Ваши владения</h2>
            {Object.values(l.properties)
              .filter((p) => p.owner === 'hero')
              .map((p) => (
                <p key={p.id}>
                  <Icon name="home" size={15} />
                  {l.objects[p.id]?.label ?? 'Старая таверна'}
                  <span>
                    Уровень {p.level} · расходы {p.expenses} / 2 ч.
                  </span>
                </p>
              ))}
            {!Object.values(l.properties).some((p) => p.owner === 'hero') && (
              <p>Ищите свободную лавку в Медных рядах или площадку в открытых землях.</p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
