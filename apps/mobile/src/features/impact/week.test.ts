import { describe, expect, it } from 'vitest';

import { weekOf } from './week';

// A Saturday, 09:35 in India.
const now = Date.parse('2026-01-17T04:05:00Z');

describe('weekOf', () => {
  it('runs from Monday to Sunday around today', () => {
    const days = weekOf(now, ['2026-01-11', '2026-01-12', '2026-01-17']);
    expect(days.map(({ when }) => when)).toEqual([
      'past',
      'past',
      'past',
      'past',
      'past',
      'today',
      'future',
    ]);
    // The 11th was last week's Sunday.
    expect(days.filter(({ shared }) => shared).map(({ weekday }) => weekday)).toEqual([1, 6]);
  });

  it('starts the day at midnight in India', () => {
    const justAfterMidnight = Date.parse('2026-01-17T18:31:00Z');
    expect(weekOf(justAfterMidnight, ['2026-01-18']).at(-1)).toEqual({
      weekday: 7,
      shared: true,
      when: 'today',
    });
  });
});
