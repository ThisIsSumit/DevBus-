import { DAY_MS, dayOf } from '@devbus/shared';
import { describe, expect, it } from 'vitest';

import { impactOf, type SharedTrip } from './impact';

const HOUR = 60 * 60_000;
/** Monday 21 December 2026, 6 pm in India. */
const NOW = dayOf('2026-12-21') + 18 * HOUR;

let count = 0;
function trip(day: string, peopleHelped = 0): SharedTrip {
  const startedAt = dayOf(day) + 9 * HOUR;
  count += 1;
  return {
    tripId: `trip-${count}`,
    routeId: 'una-hamirpur',
    direction: 'outbound',
    startedAt,
    endedAt: startedAt + HOUR,
    peopleHelped,
  };
}

/** One trip a day, ending on `last`. */
const daysUpTo = (last: string, days: number) =>
  Array.from({ length: days }, (_, index) =>
    trip(new Date(dayOf(last) - (days - 1 - index) * DAY_MS + 6 * HOUR).toISOString().slice(0, 10)),
  );

describe('impact', () => {
  it('is nothing before the first trip', () => {
    expect(impactOf([], NOW)).toEqual({
      peopleHelped: 0,
      tripsShared: 0,
      streakDays: 0,
      sharedDates: [],
      badges: [],
      lastTrip: null,
    });
  });

  it('adds up the people helped and names the last trip', () => {
    const trips = [trip('2026-12-20', 4), trip('2026-12-21', 9)];
    const impact = impactOf(trips, NOW);
    expect(impact.peopleHelped).toBe(13);
    expect(impact.tripsShared).toBe(2);
    expect(impact.lastTrip).toEqual({
      tripId: trips[1]?.tripId,
      routeId: 'una-hamirpur',
      direction: 'outbound',
      peopleHelped: 9,
      newBadges: [],
    });
  });

  it('counts the days in a row, still alive until the end of today', () => {
    const trips = daysUpTo('2026-12-20', 3);
    expect(impactOf(trips, NOW).streakDays).toBe(3);
    expect(impactOf([...trips, trip('2026-12-21')], NOW).streakDays).toBe(4);
    // A day without a trip ends it.
    expect(impactOf(trips, NOW + DAY_MS).streakDays).toBe(0);
    expect(
      impactOf([trip('2026-12-17'), trip('2026-12-19'), trip('2026-12-21')], NOW).streakDays,
    ).toBe(1);
  });

  it('takes the dates in India, not in the server time', () => {
    // 11 pm in India on the 20th is still the 20th, though it is the 20th 5:30 pm in UTC.
    const late = { ...trip('2026-12-20'), startedAt: dayOf('2026-12-20') + 23 * HOUR };
    // 1 am in India on the 21st, 7:30 pm on the 20th in UTC.
    const early = { ...trip('2026-12-21'), startedAt: dayOf('2026-12-21') + HOUR };
    expect(impactOf([late, early], NOW)).toMatchObject({
      streakDays: 2,
      sharedDates: ['2026-12-20', '2026-12-21'],
    });
  });

  it('keeps the dates of the last two weeks, once each, oldest first', () => {
    const trips = [trip('2026-11-30'), trip('2026-12-08'), trip('2026-12-14'), trip('2026-12-14')];
    expect(impactOf(trips, NOW).sharedDates).toEqual(['2026-12-08', '2026-12-14']);
  });

  it('gives the first ride badge on the first trip', () => {
    const impact = impactOf([trip('2026-12-21')], NOW);
    expect(impact.badges).toEqual(['first_ride']);
    expect(impact.lastTrip?.newBadges).toEqual(['first_ride']);
  });

  it('gives the monsoon badge for a trip in July to September', () => {
    expect(impactOf([trip('2026-06-30')], NOW).badges).not.toContain('monsoon_rider');
    expect(impactOf([trip('2026-07-01')], NOW).badges).toContain('monsoon_rider');
    expect(impactOf([trip('2026-09-30')], NOW).badges).toContain('monsoon_rider');
    expect(impactOf([trip('2026-10-01')], NOW).badges).not.toContain('monsoon_rider');
    // Midnight of 1 July in India is still 30 June in UTC.
    const atMidnight = { ...trip('2026-07-01'), startedAt: dayOf('2026-07-01') + 60_000 };
    expect(impactOf([atMidnight], NOW).badges).toContain('monsoon_rider');
  });

  it('gives the hill climber badge on the tenth trip, and fifty trips on the fiftieth', () => {
    const fifty = daysUpTo('2026-12-21', 50);
    expect(impactOf(fifty.slice(0, 9), NOW).badges).toEqual(['first_ride']);
    const tenth = impactOf(fifty.slice(0, 10), NOW);
    expect(tenth.badges).toEqual(['first_ride', 'hill_climber']);
    expect(tenth.lastTrip?.newBadges).toEqual(['hill_climber']);
    expect(impactOf(fifty.slice(0, 11), NOW).lastTrip?.newBadges).toEqual([]);
    const all = impactOf(fifty, NOW);
    // Fifty days up to 21 December start on 2 November, after the monsoon.
    expect(all.badges).toEqual(['first_ride', 'hill_climber', 'fifty_trips']);
    expect(all.lastTrip?.newBadges).toEqual(['fifty_trips']);
  });
});
