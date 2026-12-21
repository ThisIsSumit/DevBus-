import { expect, it } from 'vitest';

import { nextArrivals, type Departure } from './timetable';

/** Saturday, 09:35 in India. */
const now = Date.parse('2026-01-17T04:05:00Z');
const departure = (change: Partial<Departure>): Departure => ({
  scheduledTripId: 'trip',
  routeId: 'route',
  direction: 'outbound',
  departTime: '10:00:00',
  daysOfWeek: [1, 2, 3, 4, 5, 6, 7],
  distanceAlongM: 0,
  startsAtM: 0,
  typicalDelayS: null,
  delaySamples: 0,
  ...change,
});
const times = (changes: Partial<Departure>[], at = now) =>
  nextArrivals(changes.map(departure), at).map(({ time }) => time);

it('gives the departure time at the first stop, and later times further on', () => {
  expect(times([{ distanceAlongM: 35_000 }, {}])).toEqual([
    '2026-01-17T04:30:00.000Z',
    '2026-01-17T05:30:00.000Z',
  ]);
});

it('measures a bus coming back from the other end of the road', () => {
  const back = { direction: 'inbound' as const, startsAtM: 35_000 };
  expect(times([{ ...back, distanceAlongM: 0 }])).toEqual(['2026-01-17T05:30:00.000Z']);
  expect(times([{ ...back, distanceAlongM: 35_000 }])).toEqual(['2026-01-17T04:30:00.000Z']);
});

it('goes on to tomorrow, but only on days the bus runs', () => {
  const early = { departTime: '08:00:00' };
  expect(times([early])).toEqual(['2026-01-18T02:30:00.000Z']);
  expect(times([{ ...early, daysOfWeek: [1, 2, 3, 4, 5, 6] }])).toEqual([]);
});

it('still has last night’s bus after midnight', () => {
  // Sunday 00:10. The bus left on Saturday at 23:30, and runs on Saturdays only.
  const night = Date.parse('2026-01-17T18:40:00Z');
  const late = { departTime: '23:30:00', daysOfWeek: [6], distanceAlongM: 35_000 };
  expect(times([late], night)).toEqual(['2026-01-17T19:00:00.000Z']);
});

it('adds the usual delay, once enough runs have shown it', () => {
  const [late] = nextArrivals([departure({ typicalDelayS: 360, delaySamples: 3 })], now);
  expect(late).toMatchObject({
    serviceDate: '2026-01-17',
    time: '2026-01-17T04:36:00.000Z',
    timetableTime: '2026-01-17T04:30:00.000Z',
    delayS: 360,
  });
  const [unsure] = nextArrivals([departure({ typicalDelayS: 360, delaySamples: 2 })], now);
  expect(unsure).toMatchObject({ time: '2026-01-17T04:30:00.000Z', delayS: null });
});

it('belongs to the day the bus set off', () => {
  const night = Date.parse('2026-01-17T18:40:00Z');
  const late = departure({ departTime: '23:30:00', daysOfWeek: [6], distanceAlongM: 35_000 });
  expect(nextArrivals([late], night)[0]?.serviceDate).toBe('2026-01-17');
});
