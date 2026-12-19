import { vip as table } from '@/data';

import { sumContributions, wholeNumber } from '../accountLists';
import { valueItems } from '../items';
import type { Category, Figures } from '../types';

const figuresAt = (level: number): Figures => {
  const row = table.find((r) => r.level === level);
  return sumContributions(row === undefined ? [] : [row.bonus]);
};

export const category: Category = {
  order: 210,
  plan: ({ game, saved }) => {
    // `vip` is a number, not a list; absent = not read yet.
    const level = wholeNumber(game.raw.vip);
    if (level === undefined) return { changes: [], notApplied: [] };
    if (!table.some((r) => r.level === level)) {
      return {
        changes: [],
        notApplied: [{ category: 'vip', id: level, name: `VIP ${level}`, reason: 'level' }],
      };
    }
    if (level === saved.sources.vipLevel) return { changes: [], notApplied: [] };
    const current = figuresAt(saved.sources.vipLevel);
    return {
      changes: [
        {
          id: 'vip',
          label: 'VIP',
          current,
          next: figuresAt(level),
          items: valueItems('Level', saved.sources.vipLevel, level),
          writes: [{ path: ['sources', 'vipLevel'], value: level }],
        },
      ],
      notApplied: [],
    };
  },
};
