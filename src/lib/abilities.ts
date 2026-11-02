import type { ClassId } from './types';
export const ABILITIES: Record<
  string,
  {
    name: string;
    description: string;
    classId: ClassId;
    cost: number;
    cooldown: number;
    range: number;
    icon: string;
  }
> = {
  cleave: {
    name: 'Широкий взмах',
    description: '1к6 + сила всем соседним врагам. Одно действие.',
    classId: 'warrior',
    cost: 1,
    cooldown: 3,
    range: 1,
    icon: 'sword',
  },
  rally: {
    name: 'Несгибаемость',
    description: 'Восстановите 2 + уровень здоровья и получите защитную стойку.',
    classId: 'warrior',
    cost: 1,
    cooldown: 3,
    range: 0,
    icon: 'shield',
  },
  sand: {
    name: 'Песок в глаза',
    description: 'Противник в пределах 3 клеток ослеплён на 2 хода.',
    classId: 'rogue',
    cost: 1,
    cooldown: 3,
    range: 3,
    icon: 'eye',
  },
  vanish: {
    name: 'Шаг в тень',
    description: 'До следующего действия враги атакуют с помехой.',
    classId: 'rogue',
    cost: 1,
    cooldown: 3,
    range: 0,
    icon: 'moon',
  },
  frost: {
    name: 'Морозная игла',
    description: 'Спасбросок ловкости против 1к6 + интеллект урона; замедление на 2 хода.',
    classId: 'mage',
    cost: 2,
    cooldown: 2,
    range: 8,
    icon: 'wand',
  },
  nova: {
    name: 'Кольцо огня',
    description: '1к6 + интеллект всем врагам в радиусе 2 клеток. Оставляет огонь.',
    classId: 'mage',
    cost: 4,
    cooldown: 4,
    range: 2,
    icon: 'fire',
  },
  roots: {
    name: 'Цепкие корни',
    description: 'Спасбросок силы; при провале враг не двигается 2 хода.',
    classId: 'warden',
    cost: 3,
    cooldown: 3,
    range: 5,
    icon: 'leaf',
  },
  bloom: {
    name: 'Цветущий оберег',
    description: '1к6 + мудрость исцеления и защитная стойка.',
    classId: 'warden',
    cost: 3,
    cooldown: 3,
    range: 0,
    icon: 'heart',
  },
};
export const TALENTS: Record<string, { name: string; description: string; icon: string }> = {
  vigor: { name: 'Крепкое сердце', description: '+4 к максимальному здоровью.', icon: 'heart' },
  channel: { name: 'Глубокий источник', description: '+3 к максимальной мане.', icon: 'wand' },
  precision: { name: 'Верная рука', description: '+1 к броскам атаки.', icon: 'sword' },
  scout: { name: 'Привычка замечать', description: '+1 к мудрости, до 20.', icon: 'eye' },
};
