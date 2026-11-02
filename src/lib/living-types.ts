import type { Attribute, Location, LocationId, Tile } from './types';
export type Skill =
  | 'observe'
  | 'persuade'
  | 'deceive'
  | 'intimidate'
  | 'stealth'
  | 'athletics'
  | 'craft'
  | 'survival';
export type Primitive =
  | { type: 'check'; skill: Skill; target: string }
  | { type: 'transfer'; from: string; to: string; resource: string; amount: number }
  | {
      type: 'condition';
      target: string;
      condition: 'disguised' | 'hidden' | 'prepared' | 'warded' | 'forged';
      operation: 'apply' | 'remove';
    }
  | { type: 'relationship'; target: string; approach: 'help' | 'threaten' | 'bargain' | 'betray' }
  | {
      type: 'object';
      target: string;
      operation: 'inspect' | 'unlock' | 'open' | 'disarm' | 'destroy' | 'repair' | 'set_trap';
    }
  | { type: 'recruit'; target: string; operation: 'hire' | 'dismiss' }
  | { type: 'property'; target: string; operation: 'rent' | 'buy' | 'upgrade' | 'found' }
  | {
      type: 'faction';
      target: string;
      operation: 'support' | 'sabotage' | 'negotiate' | 'organize';
    }
  | { type: 'adventure'; target: string; operation: 'discover' | 'accept' | 'resolve' | 'abandon' }
  | { type: 'travel'; target: string }
  | { type: 'fact'; text: string }
  | { type: 'combat'; target: string };
export interface PlanStep {
  label: string;
  primitives: Primitive[];
}
export interface ActionPlan {
  title: string;
  steps: PlanStep[];
}
export interface PendingPlan {
  plan: ActionPlan;
  index: number;
  attempts: number;
  startedAt: number;
}
export interface SceneObject {
  id: string;
  location: LocationId;
  label: string;
  kind: 'door' | 'container' | 'clue' | 'bridge' | 'passage' | 'trap' | 'property';
  x: number;
  y: number;
  locked: boolean;
  opened: boolean;
  destroyed: boolean;
  visible: boolean;
  trap: boolean;
  owner: string;
  price: number;
  loot: Record<string, number>;
  clue: string;
  link: LocationId | null;
  used: boolean;
}
export interface LivingNpc {
  location: LocationId;
  home: LocationId;
  work: LocationId;
  occupation: string;
  goal: string;
  voice: string;
  secret: string;
  gold: number;
  inventory: Record<string, number>;
  trust: number;
  fear: number;
  loyalty: number;
  hired: boolean;
  wage: number;
  paidUntil: number;
  knowledge: string[];
  rumors: string[];
}
export interface FactionState {
  gold: number;
  supplies: number;
  relations: Record<string, number>;
  territory: LocationId[];
  operation: { kind: 'tax' | 'supply' | 'patrol' | 'rescue'; at: number; resolved: boolean };
  conflict: string;
}
export interface Adventure {
  id: string;
  kind: 'investigation' | 'diplomacy' | 'heist' | 'defense' | 'exploration' | 'trade';
  title: string;
  premise: string;
  giver: string;
  location: LocationId;
  target: string;
  clues: string[];
  phase: number;
  status: 'offered' | 'active' | 'completed' | 'failed' | 'abandoned';
  deadline: number;
  reward: number;
  rewardXp: number;
  payer: string;
  solution: string | null;
  participants?: string[];
  attempts: number;
}
export interface PropertyState {
  id: string;
  owner: 'hero' | string;
  level: number;
  rentUntil: number;
  nextIncome: number;
  expenses: number;
}
export interface LivingWorld {
  schema: 2;
  rumorQueue?: { text: string; origin: LocationId; at: number; delivered: boolean }[];
  locations: Record<string, Location>;
  layouts: Record<string, Tile[]>;
  objects: Record<string, SceneObject>;
  npcs: Record<string, LivingNpc>;
  factions: Record<string, FactionState>;
  adventures: Adventure[];
  properties: Record<string, PropertyState>;
  conditions: { id: string; expires: number; charges: number }[];
  pending: PendingPlan | null;
  lastPlan: { title: string; label: string; success: boolean; at: number } | null;
  nextRumor: number;
  nextEconomy: number;
  nextRoutine: number;
  generation: number;
  market: { stock: Record<string, number>; treasury: number; disruption: number };
  talents: string[];
  talentPoints: number;
}
export const SKILL_ATTRIBUTES: Record<Skill, Attribute> = {
  observe: 'wis',
  persuade: 'cha',
  deceive: 'cha',
  intimidate: 'str',
  stealth: 'dex',
  athletics: 'str',
  craft: 'int',
  survival: 'wis',
};
export const SKILL_NAMES: Record<Skill, string> = {
  observe: 'Наблюдательность',
  persuade: 'Переговоры',
  deceive: 'Обман',
  intimidate: 'Угроза',
  stealth: 'Скрытность',
  athletics: 'Атлетика',
  craft: 'Ремесло',
  survival: 'Выживание',
};
