import { describe, expect, it } from 'vitest';

import { buzzTime, formatLeft, parseAlerts, suggestedMinutes, type SavedAlert } from './savedAlert';

const MINUTE = 60_000;
const now = Date.parse('2026-01-17T04:05:00Z');

const alert: SavedAlert = {
  kind: 'trip',
  id: 'una-a-1 hamirpur-bus-stand',
  tripId: 'una-a-1',
  routeId: 'una',
  stopId: 'hamirpur-bus-stand',
  minutesBefore: 5,
  tellIfLate: true,
  firedAt: null,
  savedAt: now,
};

describe('parseAlerts', () => {
  it('reads back what was saved', () => {
    const alerts = [alert, { ...alert, id: 'other', snoozedUntil: now + MINUTE }];
    expect(parseAlerts(JSON.stringify(alerts), now + MINUTE)).toEqual(alerts);
  });

  it('leaves out old and broken alerts', () => {
    const old = { ...alert, savedAt: now - 13 * 60 * MINUTE };
    expect(parseAlerts(JSON.stringify([old, { id: 'x' }, null, alert]), now)).toEqual([alert]);
  });

  it.each([undefined, '', 'nonsense', '{}', 'null'])('starts empty from %j', (saved) => {
    expect(parseAlerts(saved, now)).toEqual([]);
  });
});

describe('buzzTime', () => {
  const time = now + 10 * MINUTE;

  it('is the chosen minutes before the bus', () => {
    expect(buzzTime(alert, time)).toBe(now + 5 * MINUTE);
  });

  it('waits for the end of a snooze', () => {
    expect(buzzTime({ ...alert, snoozedUntil: now + 7 * MINUTE }, time)).toBe(now + 7 * MINUTE);
  });
});

describe('suggestedMinutes', () => {
  it.each([
    [20, 5],
    [5.1, 5],
    [5, 2],
    [2.1, 2],
    [2, 5],
  ])('%d min away: %d', (left, minutes) => {
    expect(suggestedMinutes(now + left * MINUTE, now)).toBe(minutes);
  });
});

describe('formatLeft', () => {
  it.each([
    [5 * MINUTE, '5:00'],
    [5 * MINUTE - 1, '5:00'],
    [61_000, '1:01'],
    [0, '0:00'],
    [-1, '0:00'],
  ])('%d ms: %s', (left, text) => {
    expect(formatLeft(left)).toBe(text);
  });
});
