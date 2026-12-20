import type { LiveBus, Route, ScheduledArrival } from '@devbus/shared';
import { describe, expect, it } from 'vitest';

import { routes } from '../../../mocks/routes';

import { parseSaved, toggled } from './savedRoutes';
import { stopFor, summarize } from './summary';

const HAMIRPUR = 'hamirpur-bus-stand';
const now = Date.parse('2026-01-17T04:05:00Z');
const at = (minutes: number) => new Date(now + minutes * 60_000).toISOString();
const una = routes.find(({ id }) => id === 'una') as Route;

const bus = (
  tripId: string,
  direction: LiveBus['direction'],
  part: number,
  etas: LiveBus['etas'],
  confidence = 0.9,
): LiveBus => ({
  routeId: 'una',
  scheduledTripId: `line-${tripId}`,
  direction,
  status: 'live',
  fullness: null,
  position: {
    tripId,
    lat: 31.6,
    lng: 76.4,
    heading: 0,
    distanceAlong: una.lengthM * part,
    speed: 10,
    sharers: 2,
    confidence,
    updatedAt: at(0),
  },
  etas,
  passedAt: {},
});

const departure = (minutes: number): ScheduledArrival => ({
  scheduledTripId: `out-${minutes}`,
  routeId: 'una',
  direction: 'outbound',
  time: at(minutes),
});

const summary = (buses: LiveBus[], scheduled = [departure(15), departure(60)]) =>
  summarize({ route: una, stopId: HAMIRPUR, buses, scheduled, now });

describe('summarize', () => {
  it('gives the next live bus to your stop, and draws the one driving left to right', () => {
    const back = bus('back', 'inbound', 0.1, { [HAMIRPUR]: at(7) });
    const out = bus('out', 'outbound', 0.6, { 'una-bus-stand': at(25) });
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
});

it('uses the first stop of a route that does not call at yours', () => {
  expect(stopFor(una, 'una-bus-stand')).toBe('una-bus-stand');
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
