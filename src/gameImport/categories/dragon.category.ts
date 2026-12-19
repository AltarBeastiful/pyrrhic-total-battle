import { dragons as table } from '@/data';
import { dragonRows } from '@/state/derive';

import { asRecord, normalName, profileList, sumContributions, wholeNumber } from '../accountLists';
import { valueItems } from '../items';
import type { Category, Figures, NotAppliedLine, Write } from '../types';

const RECORD = table[0];

/** What the dragon's level and grade give from the built-in table (the table holds the one dragon). */
const figuresAt = (level: number | undefined, grade: number | undefined): Figures =>
  sumContributions(dragonRows({ level, grade }));

export const category: Category = {
  order: 220,
  plan: ({ game, saved }) => {
    const list = profileList(game, 'dragons');
    if (list === undefined || RECORD === undefined) return { changes: [], notApplied: [] };

    const notApplied: NotAppliedLine[] = [];
    let found: { level: number; grade: number } | undefined;
    for (const item of list) {
      const row = asRecord(item);
      const name = typeof row?.name === 'string' ? row.name : '';
      const line = {
        category: 'dragon',
        id: wholeNumber(row?.id) ?? name,
        name: name || `dragon ${wholeNumber(row?.id) ?? '?'}`,
      };
      const level = wholeNumber(row?.level);
      const grade = wholeNumber(row?.grade);
      if (normalName(name) !== normalName(RECORD.name)) {
        notApplied.push({ ...line, reason: 'unknown' });
      } else if (
        level === undefined ||
        grade === undefined ||
        RECORD.levels[String(level)] === undefined ||
        RECORD.grades[String(grade)] === undefined
      ) {
        notApplied.push({ ...line, reason: 'level' });
      } else {
        found = { level, grade };
      }
    }
    if (found === undefined) return { changes: [], notApplied };

    const { level, grade } = saved.sources.dragon;
    if (level === found.level && grade === found.grade) return { changes: [], notApplied };
    const writes: Write[] = [
      { path: ['sources', 'dragon', 'level'], value: found.level },
      { path: ['sources', 'dragon', 'grade'], value: found.grade },
    ];
    return {
      changes: [
        {
          id: 'dragon',
          label: 'Dragon',
          current: figuresAt(level, grade),
          next: figuresAt(found.level, found.grade),
          items: [...valueItems('Level', level, found.level), ...valueItems('Grade', grade, found.grade)],
          writes,
        },
      ],
      notApplied,
    };
  },
};
