import { describe, expect, it } from 'vitest';

import type { Route } from './routes';
import {
  nextArrivals,
  timetableAtStop,
  type DepartureAtStop as Departure,
  type TimetableDeparture,
} from './timetable';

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

describe('the timetable kept on the phone', () => {
  const road: Route = {
    id: 'route',
    code: 'HMR-UNA',
    nameEn: 'Hamirpur to Una',
    nameHi: 'हमीरपुर से ऊना',
    start: { en: 'Hamirpur', hi: 'हमीरपुर' },
    end: { en: 'Una', hi: 'ऊना' },
    shape: [
      { lat: 31.6, lng: 76.5 },
      { lat: 31.3, lng: 76.3 },
    ],
    lengthM: 40_000,
    stops: [
      { id: 'first', nameEn: 'A', nameHi: 'अ', lat: 31.6, lng: 76.5, distanceAlongM: 2000 },
      { id: 'middle', nameEn: 'B', nameHi: 'ब', lat: 31.5, lng: 76.4, distanceAlongM: 19_500 },
      { id: 'last', nameEn: 'C', nameHi: 'स', lat: 31.3, lng: 76.3, distanceAlongM: 37_000 },
    ],
  };
  const leaving = (change: Partial<TimetableDeparture>): TimetableDeparture => ({
    id: 'trip',
    routeId: 'route',
    direction: 'outbound',
    departTime: '10:00',
    daysOfWeek: [1, 2, 3, 4, 5, 6, 7],
    operatorNote: null,
    typicalDelayS: null,
    delaySamples: 0,
    ...change,
  });

  it('measures from the first stop each way, as the server does', () => {
    const departures = [
      leaving({ id: 'there' }),
      leaving({ id: 'back', direction: 'inbound' }),
      leaving({ id: 'elsewhere', routeId: 'other' }),
    ];
    // 17.5 km from either end, at 35 km/h: half an hour.
    expect(
      timetableAtStop('middle', [road], departures, now).map(({ scheduledTripId, time }) => [
        scheduledTripId,
        time,
      ]),
    ).toEqual([
      ['there', '2026-01-17T05:00:00.000Z'],
      ['back', '2026-01-17T05:00:00.000Z'],
    ]);
    expect(timetableAtStop('first', [road], [leaving({})], now)[0]?.time).toBe(
      '2026-01-17T04:30:00.000Z',
    );
  });

  it('adds the usual delay, and knows nothing of a stop on no route', () => {
    const late = leaving({ typicalDelayS: 300, delaySamples: 5 });
    expect(timetableAtStop('last', [road], [late], now)[0]).toMatchObject({
      time: '2026-01-17T05:35:00.000Z',
      timetableTime: '2026-01-17T05:30:00.000Z',
      delayS: 300,
    });
    expect(timetableAtStop('nowhere', [road], [late], now)).toEqual([]);
  });
});
