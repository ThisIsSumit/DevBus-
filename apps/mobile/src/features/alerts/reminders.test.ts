import { describe, expect, it } from 'vitest';

import { repeatingAlerts } from '../../../mocks/alerts';

import {
  checkLate,
  isSameReminder,
  readReminder,
  weeklyTimes,
  type Reminder,
  type WeeklyTime,
} from './reminders';
import type { SavedAlert } from './savedAlert';

const MINUTE = 60_000;
/** A Saturday, 09:35 in India. */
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

describe('weeklyTimes', () => {
  const [morning] = repeatingAlerts;
  if (!morning) throw new Error('No mock alerts');
  /** The same moment in India, read off the clock of the phone that runs this test. */
  const onPhone = (utc: string): WeeklyTime => {
    const date = new Date(utc);
    return { weekday: date.getDay() + 1, hour: date.getHours(), minute: date.getMinutes() };
  };

  it('rings on each day, before the bus', () => {
    const times = weeklyTimes(morning, now);
    expect(times.map(({ id }) => id)).toEqual(
      [1, 2, 3, 4, 5].map((day) => `weekly:alert-1:${day}`),
    );
    // Monday 08:20 in India.
    expect(times[0]?.when).toEqual(onPhone('2026-01-19T02:50:00Z'));
  });

  it('rings the evening before for a bus just after midnight', () => {
    const night = { ...morning, time: '00:05', daysOfWeek: [1], minutesBefore: 10 };
    expect(weeklyTimes(night, now)[0]?.when).toEqual(onPhone('2026-01-18T18:25:00Z'));
  });
});

describe('checkLate', () => {
  const expectedAt = now + 20 * MINUTE;
  const followed = { ...alert, expectedAt };

  it('first remembers when the bus was expected', () => {
    expect(checkLate(alert, expectedAt)).toEqual({ change: { expectedAt }, late: false });
  });

  it('tells once, from 10 minutes on', () => {
    expect(checkLate(followed, expectedAt + 9 * MINUTE)).toBeUndefined();
    const late = checkLate(followed, expectedAt + 10 * MINUTE);
    expect(late).toEqual({ change: { toldLate: true }, late: true });
    expect(checkLate({ ...followed, ...late?.change }, expectedAt + 30 * MINUTE)).toBeUndefined();
  });

  it('keeps quiet when not asked to tell', () => {
    expect(checkLate({ ...followed, tellIfLate: false }, expectedAt + 30 * MINUTE)).toBeUndefined();
  });
});

describe('isSameReminder', () => {
  const reminder: Reminder = {
    id: 'trip:a',
    title: 'Your bus is 5 min away',
    body: 'From Una',
    data: { kind: 'trip', tripId: 'a', stopId: 'b' },
    when: { at: now },
  };
  const weekly = { ...reminder, when: { weekday: 2, hour: 8, minute: 20 } };

  it('lets the arrival time wobble, but not move', () => {
    expect(isSameReminder(reminder, { ...reminder, when: { at: now + 14_000 } })).toBe(true);
    expect(isSameReminder(reminder, { ...reminder, when: { at: now - 15_000 } })).toBe(false);
  });

  it('sees other texts and other days', () => {
    expect(isSameReminder(undefined, reminder)).toBe(false);
    expect(isSameReminder(reminder, { ...reminder, body: 'ऊना से' })).toBe(false);
    expect(isSameReminder(weekly, { ...weekly, when: { ...weekly.when } })).toBe(true);
    expect(isSameReminder(weekly, { ...weekly, when: { ...weekly.when, weekday: 3 } })).toBe(false);
    expect(isSameReminder(reminder, weekly)).toBe(false);
  });
});

describe('readReminder', () => {
  it('only accepts what the app has put there', () => {
    expect(readReminder({ kind: 'weekly', stopId: 'b' })).toEqual({ kind: 'weekly', stopId: 'b' });
    expect(readReminder({ kind: 'trip', stopId: 'b' })).toBeUndefined();
    expect(readReminder(undefined)).toBeUndefined();
  });
});
