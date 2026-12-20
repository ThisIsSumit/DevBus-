import type { LiveBus, Route } from '@devbus/shared';
import { describe, expect, it } from 'vitest';

import { dropProgress, formatKm } from './progress';

const route = {
  stops: [
    { id: 'hamirpur', distanceAlongM: 0 },
    { id: 'middle', distanceAlongM: 20_000 },
    { id: 'una', distanceAlongM: 50_000 },
  ],
} as Route;
const bus = (direction: LiveBus['direction'], distanceAlong: number) =>
  ({ direction, position: { distanceAlong } }) as LiveBus;

describe('dropProgress', () => {
  it('counts towards the end of the route', () => {
    expect(dropProgress(route, bus('outbound', 10_000), 'una')).toEqual({
      part: 0.2,
      left: 40_000,
    });
  });

  it('counts down the route for a bus coming back', () => {
    expect(dropProgress(route, bus('inbound', 35_000), 'middle')).toEqual({
      part: 0.5,
      left: 15_000,
    });
  });

  it('goes below zero once past the stop', () => {
    expect(dropProgress(route, bus('inbound', 19_000), 'middle')).toEqual({
      part: 1,
      left: -1000,
    });
  });
});

describe('formatKm', () => {
  it.each([
    [21_400, '21'],
    [9_960, '10'],
    [3_440, '3.4'],
    [-5, '0.0'],
  ])('%d m: %s', (metres, text) => {
    expect(formatKm(metres)).toBe(text);
  });
});
