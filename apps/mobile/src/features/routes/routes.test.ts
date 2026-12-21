import type { LiveBus, Route, ScheduledArrival } from '@devbus/shared';
import { describe, expect, it } from 'vitest';

import { UNA_BUS_STAND_ID, UNA_ROUTE_ID } from '../../../mocks/ids';
import { routes } from '../../../mocks/routes';
import { YOUR_STOP_ID } from '../../stores/mapSelection';

import { parseSaved, toggled } from './savedRoutes';
import { stopFor, summarize } from './summary';

const HAMIRPUR = YOUR_STOP_ID;
const now = Date.parse('2026-01-17T04:05:00Z');
const at = (minutes: number) => new Date(now + minutes * 60_000).toISOString();
const una = routes.find(({ id }) => id === UNA_ROUTE_ID) as Route;

const bus = (
  tripId: string,
  direction: LiveBus['direction'],
  part: number,
  etas: LiveBus['etas'],
  confidence = 0.9,
): LiveBus => ({
  routeId: UNA_ROUTE_ID,
  scheduledTripId: `line-${tripId}`,
  direction,
  status: 'live',
  fullness: null,
  breakdown: false,
  position: {
    tripId,
    lat: 31.6,
    lng: 76.4,
    heading: 0,
    distanceAlong: una.lengthM * part,
    speed: 10,
    sharers: 2,
    // Low confidence in these tests means one trusted rider.
    trusted: confidence < 0.5 ? 1 : 2,
    confidence,
    updatedAt: at(0),
  },
  etas,
  delayS: 0,
  passedAt: {},
});

const departure = (minutes: number): ScheduledArrival => ({
  scheduledTripId: `out-${minutes}`,
  routeId: UNA_ROUTE_ID,
  direction: 'outbound',
  serviceDate: '2026-01-17',
  time: at(minutes),
  timetableTime: at(minutes),
  delayS: null,
});

const summary = (buses: LiveBus[], scheduled = [departure(15), departure(60)]) =>
  summarize({ route: una, stopId: HAMIRPUR, buses, scheduled, now });

describe('summarize', () => {
  it('gives the next live bus to your stop, and draws the one driving left to right', () => {
    const back = bus('back', 'inbound', 0.1, { [HAMIRPUR]: at(7) });
    const out = bus('out', 'outbound', 0.6, { [UNA_BUS_STAND_ID]: at(25) });
    expect(summary([back, out])).toEqual({
      route: una,
      live: 2,
      bus: { tripId: 'out', place: 0.6 },
      next: { kind: 'live', time: now + 7 * 60_000, lowConfidence: false },
    });
    expect(summary([back]).bus?.tripId).toBe('back');
  });

  it('says when that bus is uncertain', () => {
    const back = bus('back', 'inbound', 0.1, { [HAMIRPUR]: at(18) }, 0.35);
    expect(summary([back]).next).toMatchObject({ kind: 'live', lowConfidence: true });
  });

  it('gives the next departure when no live bus is coming', () => {
    const next = { kind: 'scheduled', time: now + 15 * 60_000, atStart: true };
    expect(summary([bus('out', 'outbound', 0.6, {})])).toMatchObject({ live: 1, next });
    expect(summary([])).toMatchObject({ live: 0, bus: undefined, next });
    expect(summary([], []).next).toBeUndefined();
  });

  it('keeps the time of the timetable beside the usual one', () => {
    const late = { ...departure(15), time: at(21), delayS: 360 };
    expect(summary([], [late]).next).toEqual({
      kind: 'scheduled',
      time: now + 21 * 60_000,
      timetableTime: now + 15 * 60_000,
      usualDelayS: 360,
      atStart: true,
    });
  });
});

it('uses the first stop of a route that does not call at yours', () => {
  expect(stopFor(una, UNA_BUS_STAND_ID)).toBe(UNA_BUS_STAND_ID);
  expect(stopFor(una, 'elsewhere')).toBe(HAMIRPUR);
});

describe('saved routes', () => {
  it('adds and removes a route', () => {
    expect(toggled(['una'], 'mandi')).toEqual(['una', 'mandi']);
    expect(toggled(['una', 'mandi'], 'una')).toEqual(['mandi']);
  });

  it.each([
    [undefined, []],
    ['nonsense', []],
    ['{}', []],
    ['["una",3,null]', ['una']],
  ])('reads %j', (saved, ids) => {
    expect(parseSaved(saved)).toEqual(ids);
  });
});
