import { dayOf, type DutyTrip } from '@devbus/shared';
import { expect, it } from 'vitest';

import { UNA_ROUTE_ID } from '../../../mocks/ids';
import { routes } from '../../../mocks/routes';

import { parseDuty, tripToJoin } from './duty';

it('reads back a verified conductor', () => {
  expect(parseDuty('{"routeId":"una","onDuty":true}')).toEqual({ routeId: 'una', onDuty: true });
});

it.each([undefined, '', 'nonsense', '{}', '{"routeId":"","onDuty":true}', '{"routeId":"una"}'])(
  'asks for the PIN again after %j',
  (saved) => {
    expect(parseDuty(saved)).toBeUndefined();
  },
);

const una = routes.find(({ id }) => id === UNA_ROUTE_ID)!;
const hamirpur = una.stops[0]!;
const unaStand = una.stops.at(-1)!;
const trips: DutyTrip[] = [
  { scheduledTripId: 'a', direction: 'outbound', departTime: '07:30', status: 'done' },
  { scheduledTripId: 'b', direction: 'outbound', departTime: '08:30', status: 'next' },
  { scheduledTripId: 'c', direction: 'inbound', departTime: '08:35', status: 'live' },
];
/** On a Saturday, India time. */
const at = (clock: string) => dayOf('2026-01-17') + Date.parse(`1970-01-01T${clock}:00Z`);
const join = (clock: string, here = hamirpur, joined: string[] = []) =>
  tripToJoin(trips, una, joined, at(clock), here)?.scheduledTripId;

it('joins the departure due at the stop where the phone is', () => {
  expect(join('08:29')).toBe('b');
  expect(join('08:50')).toBe('b');
  // Another conductor may share it already: it is the same bus.
  expect(join('08:36', unaStand)).toBe('c');
});

it('waits for the departure, and lets one go that left long ago', () => {
  expect(join('08:27')).toBeUndefined();
  expect(join('08:51')).toBeUndefined();
});

it('leaves out departures from elsewhere, those that are over, and those it shared', () => {
  expect(join('08:30', unaStand)).toBeUndefined();
  expect(join('07:31')).toBeUndefined();
  expect(join('08:30', hamirpur, ['b'])).toBeUndefined();
});
