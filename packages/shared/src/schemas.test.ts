import { describe, expect, it } from 'vitest';

import { busEta, locationBatch, locationPoint, MAX_POINTS_PER_BATCH, phone, room } from './index';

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

it('accepts arrival times by stop', () => {
  expect(busEta.safeParse({ tripId: 't1', etas: { s1: now } }).success).toBe(true);
});

it('accepts only route and stop rooms', () => {
  expect(room.safeParse('route:una-hamirpur').success).toBe(true);
  expect(room.safeParse('admin:1').success).toBe(false);
});

it('accepts only Indian mobile numbers', () => {
  expect(phone.safeParse('9876543210').success).toBe(true);
  expect(phone.safeParse('5876543210').success).toBe(false);
});
