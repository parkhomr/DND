import { NPCS } from '../src/lib/content';
import { npcsAt, knownObjects, allLocations } from '../src/lib/world';
import type { ActionPlan, Primitive, Skill } from '../src/lib/living-types';
import type { Campaign } from '../src/lib/types';
import { ensureLiving } from './living-world';
export const oneStep = (title: string, primitives: Primitive[]): ActionPlan => ({
  title,
  steps: [{ label: title, primitives }],
});
export const checked = (title: string, skill: Skill, target: string, effect: Primitive) =>
  oneStep(title, [{ type: 'check', skill, target }, effect]);
// This is an authored adapter to the same primitives as AI, not a separate consequence engine.
export function demoPlan(text: string, c: Campaign): ActionPlan | null {
  const t = text.toLowerCase().replaceAll('ё', 'е');
  const l = ensureLiving(c);
  const npc =
    npcsAt(c).find((id) => t.includes(NPCS[id].name.toLowerCase().split(' ')[0].slice(0, -1))) ??
    npcsAt(c)[0];
  const objects = knownObjects(c);
  const obj =
    objects.find((o) => t.includes(o.label.toLowerCase().split(' ')[0].slice(0, -1))) ?? objects[0];
  if (/расслед.*убий|убий.*расслед/.test(t)) {
    const a = l.adventures.find((a) => a.kind === 'investigation' && a.status === 'active');
    const evidence =
      a &&
      a.clues.map((id) => l.objects[id]).find((o) => o.location === c.world.location && !o.used);
    return evidence
      ? checked('Изучить свидетельство', 'observe', evidence.id, {
          type: 'object',
          target: evidence.id,
          operation: 'inspect',
        })
      : null;
  }
  if (/слух|нов.*дел|нов.*приключ|возможност/.test(t))
    return oneStep('Узнать, кому нужна помощь', [
      { type: 'adventure', target: 'rumor', operation: 'discover' },
    ]);
  if (/нов.*путь|развед.*мест|развед.*дорог/.test(t))
    return checked('Разведать новый путь', 'survival', 'hero', {
      type: 'object',
      target: ensureExploration(c),
      operation: 'open',
    });
  if (/наня|найм|сопровож/.test(t) && npc)
    return oneStep(`Нанять ${NPCS[npc].name}`, [
      { type: 'recruit', target: npc, operation: 'hire' },
    ]);
  if (/увол|распуст|отпуст.*спут/.test(t)) {
    const hired = Object.entries(l.npcs).find(([, n]) => n.hired)?.[0];
    if (hired)
      return oneStep('Отпустить спутника', [
        { type: 'recruit', target: hired, operation: 'dismiss' },
      ]);
  }
  if (/подкуп|взят|дать.*монет/.test(t) && npc)
    return {
      title: 'Договориться за деньги',
      steps: [
        {
          label: 'Предложить оплату',
          primitives: [
            {
              type: 'transfer',
              from: 'hero',
              to: npc,
              resource: 'gold',
              amount: Math.min(20, Number(t.match(/\d+/)?.[0] ?? 5)),
            },
          ],
        },
        {
          label: 'Закрепить договорённость',
          primitives: [
            { type: 'check', skill: 'persuade', target: npc },
            { type: 'relationship', target: npc, approach: 'bargain' },
          ],
        },
      ],
    };
  if (/подлож|поддел|грамот/.test(t))
    return checked('Изготовить подложную грамоту', 'craft', 'hero', {
      type: 'condition',
      target: 'hero',
      condition: 'forged',
      operation: 'apply',
    });
  if (/переод|маскир|облич|притвор/.test(t))
    return checked('Подготовить маскировку', 'deceive', 'hero', {
      type: 'condition',
      target: 'hero',
      condition: 'disguised',
      operation: 'apply',
    });
  if (/следить|прослед|скрыть|крадуч|спрят/.test(t))
    return checked('Скрытно занять позицию', 'stealth', 'hero', {
      type: 'condition',
      target: 'hero',
      condition: 'hidden',
      operation: 'apply',
    });
  if (/подготов.*ловуш|установ.*ловуш/.test(t))
    return checked('Подготовить засаду', 'craft', 'hero', {
      type: 'condition',
      target: 'hero',
      condition: 'prepared',
      operation: 'apply',
    });
  if (/оберег|благослов/.test(t))
    return checked('Наложить защитный оберег', 'observe', 'hero', {
      type: 'condition',
      target: 'hero',
      condition: 'warded',
      operation: 'apply',
    });
  if (/обезвред/.test(t) && obj)
    return checked('Обезвредить ловушку', 'craft', obj.id, {
      type: 'object',
      target: obj.id,
      operation: 'disarm',
    });
  if (/взлом|отмыч|отпер/.test(t) && obj)
    return checked('Вскрыть замок', 'craft', obj.id, {
      type: 'object',
      target: obj.id,
      operation: 'unlock',
    });
  if (/почин|ремонт|восстанов.*мост/.test(t)) {
    const bridge = objects.find((o) => o.kind === 'bridge');
    if (bridge)
      return checked('Починить переправу', 'craft', bridge.id, {
        type: 'object',
        target: bridge.id,
        operation: 'repair',
      });
  }
  if (/разруш.*мост|слом.*переправ/.test(t)) {
    const bridge = objects.find((o) => o.kind === 'bridge');
    if (bridge)
      return checked('Разрушить переправу', 'athletics', bridge.id, {
        type: 'object',
        target: bridge.id,
        operation: 'destroy',
      });
  }
  if (/откры|вскры/.test(t) && obj)
    return oneStep('Открыть ' + obj.label, [{ type: 'object', target: obj.id, operation: 'open' }]);
  if (/объект|реестр|ведомост|расслед|находк|осмотр.*мост/.test(t) && obj)
    return checked('Изучить ' + obj.label, 'observe', obj.id, {
      type: 'object',
      target: obj.id,
      operation: 'inspect',
    });
  if (/аренд|куп.*лавк|улучш|поселен|основ.*лагер/.test(t)) {
    const property = objects.find((o) => o.kind === 'property');
    if (property)
      return oneStep('Оформить дело', [
        {
          type: 'property',
          target: property.id,
          operation: /улучш/.test(t)
            ? 'upgrade'
            : /аренд/.test(t)
              ? 'rent'
              : /поселен|лагер/.test(t)
                ? 'found'
                : 'buy',
        },
      ]);
  }
  if (/саботаж|снабжен|переговор.*фракц|организац|восстан/.test(t)) {
    const target = Object.entries(l.factions).find(([, f]) =>
      f.territory.includes(c.world.location),
    )?.[0];
    if (target) {
      const operation = /саботаж/.test(t)
        ? 'sabotage'
        : /организац|восстан/.test(t)
          ? 'organize'
          : /переговор/.test(t)
            ? 'negotiate'
            : 'support';
      const effect: Primitive = { type: 'faction', target, operation };
      return operation === 'support'
        ? oneStep('Поддержать снабжение', [effect])
        : checked(
            'Повлиять на фракцию',
            operation === 'sabotage' ? 'stealth' : 'persuade',
            target,
            effect,
          );
    }
  }
  // Names of discovered sites are resolved structurally rather than added to a keyword list.
  if (/иду|отправ|пойд|верн/.test(t)) {
    const destination = Object.values(allLocations(c)).find(
      (loc) => t.includes(loc.name.toLowerCase().split(' ')[0]) && loc.id !== c.world.location,
    );
    if (destination)
      return oneStep('Отправиться: ' + destination.name, [
        { type: 'travel', target: destination.id },
      ]);
  }
  return null;
}
function ensureExploration(c: Campaign) {
  const l = ensureLiving(c);
  const id = c.world.location + ':explore';
  l.objects[id] ??= {
    id,
    location: c.world.location,
    label: 'Неизведанная тропа',
    kind: 'passage',
    x: 20,
    y: 40,
    locked: false,
    opened: false,
    destroyed: false,
    visible: true,
    trap: false,
    owner: 'city',
    price: 0,
    loot: {},
    clue: '',
    link: null,
    used: false,
  };
  return id;
}
