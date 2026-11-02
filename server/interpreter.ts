import { ABILITIES } from '../src/lib/abilities';
import { locationFor, npcsAt, allLocations, knownObjects } from '../src/lib/world';
import { ITEMS, LOCATION_ALIASES, LOCATIONS, NPCS, NPC_ALIASES } from '../src/lib/content';
import type { Campaign, Intent, IntentKind } from '../src/lib/types';
export const intent = (kind: IntentKind, target = '', detail = ''): Intent => ({
  kind,
  target,
  detail,
});
export function interpretDemo(text: string, c: Campaign): Intent {
  const t = text.toLocaleLowerCase('ru').replaceAll('ё', 'е');
  if (c.combat) {
    const ability = Object.entries(ABILITIES).find(
      ([, a]) =>
        a.classId === c.hero.classId &&
        a.name
          .toLowerCase()
          .split(' ')
          .filter((w) => w.length >= 3)
          .every((w) => t.includes(w.slice(0, 3))),
    );
    if (ability)
      return intent(
        'ability',
        ability[0],
        c.combat.enemies.find((e) => e.hp > 0 && t.includes(e.name.toLowerCase().split(' ')[0]))
          ?.id ??
          c.combat.enemies.find((e) => e.hp > 0)?.id ??
          '',
      );
  }
  const referencedNpc = Object.entries(NPC_ALIASES).find(([, names]) =>
    names.some((n) => t.includes(n)),
  )?.[0];
  const npc = referencedNpc ?? npcsAt(c)[0] ?? '';
  const location =
    Object.entries(LOCATION_ALIASES).find(([, names]) => names.some((n) => t.includes(n)))?.[0] ??
    '';
  const item =
    Object.keys(ITEMS).find((id) =>
      ITEMS[id].name
        .toLowerCase()
        .split(' ')
        .some((w) => w.length > 4 && t.includes(w.slice(0, -1))),
    ) ??
    (/зел|лечебн/.test(t)
      ? 'potion'
      : /настой|ман[ау]/.test(t)
        ? 'ether'
        : /хлеб|ед[уыа]|поесть/.test(t)
          ? 'bread'
          : '');
  if (/расслед.*убий|убий.*расслед/.test(t)) return intent('improvise', '', text);
  if (/куп.*(дом|таверн|здани)|откр.*таверн/.test(t)) return intent('property', 'tavern', text);
  if (/подж|сжеч|сжиг|пожар/.test(t)) return intent('burn', c.world.location, text);
  if (/укра|крад|обокр|вору|карман|ограб/.test(t)) return intent('steal', npc, text);
  if (/прод[ао]/.test(t)) return intent('sell', item, text);
  if (/куп|заказ|приобр/.test(t)) return intent('buy', item || 'bread', text);
  if (/вып[ьи]|использ|съес|восстанов.*ман/.test(t)) return intent('use', item || 'potion', text);
  if (/экип|надеть|вооруж/.test(t)) return intent('equip', item, text);
  if (/атак|удар|уб[ьи]|напас|сраж|противник|бой|охот/.test(t))
    return intent('attack', referencedNpc ?? '', text);
  if (/искр|заклин|колдов|огнен|магия|лечу|исцел|дыхани|живой свет/.test(t))
    return intent('cast', text, text);
  if (/защит|блок|стойк/.test(t)) return intent('guard', '', text);
  if (/беж|отступ|сбеж/.test(t)) return intent('flee', '', text);
  if (/отдых|спать|ночлег|посп|снять комнат/.test(t)) return intent('rest', '', text);
  if (/жд[ауе]|подожд|время/.test(t)) return intent('wait', '', text);
  if (/вступ|присоед|гильди|серы[емх].*нит/.test(t))
    return intent(
      'join',
      /двор/.test(t)
        ? 'court'
        : /орден/.test(t)
          ? 'flame'
          : /союз/.test(t)
            ? 'merchants'
            : 'threads',
      text,
    );
  if (/освобод|спасти.*заключ|вызвол|звонар/.test(t) && c.world.location === 'square')
    return intent('quest', 'prisoner', text);
  if (location && /ид[уте]|иду|пойд|отправ|возвр|вый|спус|пере[йх]|направ|путешеств/.test(t))
    return intent('travel', location, text);
  if (/поговор|говор|спро|сказать|бесед|привет|диалог/.test(t)) return intent('talk', npc, text);
  if (/убед|обман|уговор|запуг|посланник|представ/.test(t)) return intent('persuade', npc, text);
  if (/обыск|исслед|поиск|искать|следы|сундук|алтар|колодец|камин|колокол/.test(t))
    return intent('search', '', text);
  if (/осмотр|смотр|огляд|прислуш|объявлен/.test(t)) return intent('look', '', text);
  return intent('improvise', '', text);
}
export function visibleContext(c: Campaign) {
  return {
    hero: c.hero,
    scene: { ...locationFor(c), npcs: npcsAt(c), objects: undefined },
    objects: knownObjects(c)
      .sort((a, b) => Number(a.used) - Number(b.used))
      .slice(0, 7)
      .map((o) => ({
        id: o.id,
        label: o.label,
        kind: o.kind,
        locked: o.locked,
        opened: o.opened,
        destroyed: o.destroyed,
        owner: o.owner,
        price: o.price,
      })),
    activePlan: c.world.living?.pending,
    adventures: c.world.living?.adventures.filter((a) => ['offered', 'active'].includes(a.status)),
    contracts: npcsAt(c).map((id) => ({
      id,
      hireable: ['jasen', 'oren'].includes(id),
      wage: c.world.living?.npcs[id].wage,
    })),
    time: c.world.tick,
    worldFacts: c.world.facts.slice(-6),
    summary: c.summary.slice(-1000),
    recentEvents: c.events.slice(-4).map((e) => ({ ...e, text: e.text.slice(0, 280) })),
    quests: c.world.quests,
    abilities: Object.entries(ABILITIES)
      .filter(([, a]) => a.classId === c.hero.classId)
      .map(([id, a]) => ({ id, ...a })),
    combat: c.combat
      ? { round: c.combat.round, player: c.combat.player, enemies: c.combat.enemies }
      : null,
    npcs: npcsAt(c).map((id) => ({
      id,
      name: NPCS[id].name,
      description: NPCS[id].description,
      relationship: c.world.npcs[id].relationship,
      memories: c.world.npcs[id].memories.slice(-4).map((m) => m.slice(0, 200)),
    })),
    allowedLocations: locationFor(c).exits.map((id) => ({
      id,
      name: locationFor(c, id).name,
    })),
    items: Object.values(ITEMS).map(({ id, name }) => ({ id, name })),
  };
}
