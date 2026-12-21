import type { LiveBus } from '@devbus/shared';
import { describe, expect, it } from 'vitest';

import { UNA_BUS_STAND_ID, UNA_ROUTE_ID } from '../../../mocks/ids';
import { routes } from '../../../mocks/routes';
import { YOUR_STOP_ID } from '../../stores/mapSelection';

import { confidenceLevel, destinationOf, formatCountdown, stopsOnTrip } from './trip';

const route = routes.find(({ id }) => id === UNA_ROUTE_ID)!;
const HAMIRPUR = YOUR_STOP_ID;
const UNA = UNA_BUS_STAND_ID;

/** Between the first two stops of its trip. */
function bus(direction: LiveBus['direction'], confidence = 0.9): LiveBus {
  const ids = route.stops.map(({ id }) => id);
  if (direction === 'inbound') ids.reverse();
  const [first, ...ahead] = ids;
  return {
    routeId: route.id,
    scheduledTripId: 'trip',
    direction,
    status: 'live',
    fullness: null,
    breakdown: false,
    position: {
      tripId: 'una-x-1',
      lat: 31.5,
      lng: 76.4,
      heading: 0,
      distanceAlong: 100,
      speed: 10,
      sharers: 2,
      // Low confidence in these tests means one trusted rider.
      trusted: confidence < 0.5 ? 1 : 2,
      confidence,
      updatedAt: '2026-01-17T04:05:00.000Z',
    },
    etas: Object.fromEntries(ahead.map((id) => [id, '2026-01-17T04:12:00.000Z'])),
    delayS: 0,
    passedAt: { [first!]: '2026-01-17T03:00:00.000Z' },
  };
}

describe('a trip', () => {
  it('lists the stops in the order the bus reaches them', () => {
    const inbound = stopsOnTrip(route, bus('inbound'));
    expect(inbound[0]).toMatchObject({ passed: true, time: Date.parse('2026-01-17T03:00:00Z') });
    expect(inbound[0]?.stop.id).toBe(UNA);
    expect(inbound.at(-1)?.stop.id).toBe(HAMIRPUR);
    expect(inbound.filter(({ passed }) => passed)).toHaveLength(1);
    expect(stopsOnTrip(route, bus('outbound'))[0]?.stop.id).toBe(HAMIRPUR);
    // The route itself is shared with every other screen.
    expect(route.stops[0]?.id).toBe(HAMIRPUR);
  });

  it('counts down to your stop, or to the last one when the bus is not coming to you', () => {
    const towards = destinationOf(stopsOnTrip(route, bus('inbound')), HAMIRPUR);
    expect(towards).toMatchObject({ reason: 'arrives', stop: { id: HAMIRPUR } });
    const away = destinationOf(stopsOnTrip(route, bus('outbound')), HAMIRPUR);
    expect(away).toMatchObject({ reason: 'leftYours', stop: { id: UNA } });
    const elsewhere = destinationOf(stopsOnTrip(route, bus('outbound')), 'mandi-bus-stand');
    expect(elsewhere).toMatchObject({ reason: 'lastStop', stop: { id: UNA } });
  });

  it('is sure with two trusted riders, and unsure with one', () => {
    const withTrusted = (trusted: number) => {
      const shared = bus('inbound');
      return confidenceLevel({ ...shared, position: { ...shared.position, trusted } });
    };
    expect([0, 1, 2, 3].map(withTrusted)).toEqual(['low', 'low', 'high', 'high']);
  });

  it('formats the countdown', () => {
    expect(formatCountdown(418_900)).toBe('06:58');
    expect(formatCountdown(3_600_000)).toBe('1:00:00');
    expect(formatCountdown(-5)).toBe('00:00');
  });
});
