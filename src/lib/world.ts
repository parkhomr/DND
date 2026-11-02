import { LOCATIONS, NPCS } from './content';
import type { Campaign, Location, LocationId, PublicCampaign } from './types';
type State = Pick<Campaign, 'world'> | Pick<PublicCampaign, 'world'>;
export function allLocations(c: State): Record<string, Location> {
  return { ...LOCATIONS, ...c.world.living?.locations };
}
export function locationFor(c: State, id: LocationId = c.world.location): Location {
  const found =
    c.world.living?.locations[id] ?? (Object.hasOwn(LOCATIONS, id) ? LOCATIONS[id] : undefined);
  if (!found) throw new Error('Это место ещё не открыто.');
  const exits = [...found.exits];
  for (const site of Object.values(c.world.living?.locations ?? {}))
    if (site.exits.includes(id) && !exits.includes(site.id)) exits.push(site.id);
  for (const o of Object.values(c.world.living?.objects ?? {})) {
    if (o.kind === 'passage' && o.opened && !o.destroyed && o.link) {
      if (o.location === id && !exits.includes(o.link)) exits.push(o.link);
      if (o.link === id && !exits.includes(o.location)) exits.push(o.location);
    }
    if (o.kind === 'bridge' && o.destroyed && o.link) {
      if (o.location === id) {
        const index = exits.indexOf(o.link);
        if (index >= 0) exits.splice(index, 1);
      }
      if (o.link === id) {
        const index = exits.indexOf(o.location);
        if (index >= 0) exits.splice(index, 1);
      }
    }
  }
  return { ...found, exits };
}
export function npcsAt(c: State, id: LocationId = c.world.location) {
  if (c.world.destroyed.includes(id)) return [];
  return Object.keys(NPCS).filter(
    (n) => c.world.npcs[n]?.alive && (c.world.living?.npcs[n]?.location ?? NPCS[n].location) === id,
  );
}
export function knownObjects(c: State, id: LocationId = c.world.location) {
  return Object.values(c.world.living?.objects ?? {}).filter((o) => o.location === id && o.visible);
}
