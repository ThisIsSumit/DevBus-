import { describe, expect, it } from 'vitest';

import {
  busEta,
  confidenceOf,
  dateOf,
  dayOf,
  hourOfWeek,
  locationBatch,
  locationPoint,
  MAX_POINTS_PER_BATCH,
  phone,
  room,
  timetableAt,
  usualDelayS,
} from './index';

const now = '2026-01-15T09:30:00.000Z';
const point = {
  recordedAt: now,
  lat: 31.68,
  lng: 76.52,
  accuracyM: 12,
  speed: 8,
  heading: null,
  battery: 0.8,
};

describe('location points', () => {
  it('accepts a full batch and refuses a larger one', () => {
    const points = (count: number) => ({ points: Array(count).fill(point) });
    expect(locationBatch.safeParse(points(MAX_POINTS_PER_BATCH)).success).toBe(true);
    expect(locationBatch.safeParse(points(MAX_POINTS_PER_BATCH + 1)).success).toBe(false);
  });

  it('refuses inaccurate points and impossible places', () => {
    expect(locationPoint.safeParse({ ...point, accuracyM: 60 }).success).toBe(false);
    expect(locationPoint.safeParse({ ...point, lat: 91 }).success).toBe(false);
  });
});

it('accepts arrival times by stop, with the delay', () => {
  expect(busEta.safeParse({ tripId: 't1', etas: { s1: now }, delayS: -30 }).success).toBe(true);
  expect(busEta.safeParse({ tripId: 't1', etas: { s1: now }, delayS: null }).success).toBe(true);
  expect(busEta.safeParse({ tripId: 't1', etas: { s1: now } }).success).toBe(false);
});

it('has high confidence from two trusted riders', () => {
  expect([0, 1, 2, 3].map((trusted) => confidenceOf({ trusted }))).toEqual([
    'low',
    'low',
    'high',
    'high',
  ]);
});

it('reads the timetable in India time, whatever the zone of the machine', () => {
  // Saturday 17 January 2026.
  const day = dayOf('2026-01-17');
  expect(new Date(day).toISOString()).toBe('2026-01-16T18:30:00.000Z');
  expect(new Date(timetableAt(day, '08:30:00', 35_000)).toISOString()).toBe(
    '2026-01-17T04:00:00.000Z',
  );
  expect(dateOf(Date.parse('2026-01-17T18:40:00Z'))).toBe('2026-01-18');
  // Monday 00:00 is 0; Saturday 09:30 is 5 days and 9 hours on.
  expect(hourOfWeek(Date.parse('2026-01-11T18:30:00Z'))).toBe(0);
  expect(hourOfWeek(Date.parse('2026-01-17T04:00:00Z'))).toBe(5 * 24 + 9);
});

it('believes a usual delay from 3 runs', () => {
  expect(usualDelayS({ typicalDelayS: 300, delaySamples: 2 })).toBeNull();
  expect(usualDelayS({ typicalDelayS: 300, delaySamples: 3 })).toBe(300);
});

it('accepts only route and stop rooms', () => {
  expect(room.safeParse('route:una-hamirpur').success).toBe(true);
  expect(room.safeParse('admin:1').success).toBe(false);
});

it('accepts only Indian mobile numbers', () => {
  expect(phone.safeParse('9876543210').success).toBe(true);
  expect(phone.safeParse('5876543210').success).toBe(false);
});
