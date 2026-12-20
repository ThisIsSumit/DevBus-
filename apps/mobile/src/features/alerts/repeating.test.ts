import { describe, expect, it } from 'vitest';

import { daysText, nextTime, shortClock } from './repeating';

const at = (text: string) => Date.parse(`${text}+05:30`);
const weekdays = { time: '08:30', daysOfWeek: [1, 2, 3, 4, 5], minutesBefore: 10 };

describe('nextTime', () => {
  it.each([
    // 16 January 2026 is a Friday.
    ['later today', '2026-01-16T08:00', '2026-01-16T08:20'],
    ['after the weekend, once today is over', '2026-01-16T08:20', '2026-01-19T08:20'],
    ['after the weekend, on a day off', '2026-01-17T09:35', '2026-01-19T08:20'],
  ])('%s', (_, now, buzz) => {
    expect(nextTime(weekdays, at(now))).toEqual({
      buzzAt: at(buzz),
      busAt: at(buzz) + 10 * 60_000,
    });
  });

  it('waits a whole week for an alert on one day', () => {
    const friday = { time: '17:45', daysOfWeek: [5], minutesBefore: 15 };
    expect(nextTime(friday, at('2026-01-16T17:40'))?.buzzAt).toBe(at('2026-01-23T17:30'));
  });
});

describe('daysText', () => {
  const name = (day: number) => ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][day] ?? '';
  it.each([
    [[1, 2, 3, 4, 5], 'Mon–Fri'],
    [[5], 'Fri'],
    [[7, 6], 'Sat, Sun'],
    [[1, 2, 3, 5], 'Mon–Wed, Fri'],
    [[1, 2, 3, 4, 5, 6, 7], 'Mon–Sun'],
  ])('%j: %s', (days, text) => {
    expect(daysText(days, name)).toBe(text);
  });
});

it.each([
  ['08:30', '8:30'],
  ['17:45', '5:45'],
  ['00:05', '12:05'],
  ['12:10', '12:10'],
])('writes %s as %s', (clock, text) => {
  expect(shortClock(clock)).toBe(text);
});
