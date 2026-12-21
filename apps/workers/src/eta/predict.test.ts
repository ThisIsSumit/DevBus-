import { expect, it } from 'vitest';

import { passedBetween, predict } from './predict';

const MINUTE = 60_000;
const START = Date.parse('2026-01-17T04:00:00Z');
const clock = (minutes: number) => new Date(START + minutes * MINUTE).toISOString();
const stops = [0, 3500, 7000].map((along, n) => ({ stopId: `s${n}`, along }));

it('predicts the stops ahead at 35 km/h, in either direction', () => {
  // 3.5 km are 6 minutes.
  const bus = { at: START, along: 3500 };
  expect(predict(stops, bus, 1)).toEqual({ s2: clock(6) });
  expect(predict(stops, bus, -1)).toEqual({ s0: clock(6) });
  expect(predict(stops, { at: START, along: 0 }, 1)).toEqual({ s1: clock(6), s2: clock(12) });
});

it('tells when the bus went by the stops between two places', () => {
  const at = (minutes: number, along: number) => ({ at: START + minutes * MINUTE, along });
  expect(passedBetween(stops, at(0, 3000), at(4, 4000), 1)).toEqual({ s1: clock(2) });
  expect(passedBetween(stops, at(0, 4000), at(4, 3000), -1)).toEqual({ s1: clock(2) });
  expect(passedBetween(stops, at(0, 3600), at(4, 4000), 1)).toEqual({});
  // The place before was the wrong one, and the bus is put back.
  expect(passedBetween(stops, at(0, 4000), at(4, 3000), 1)).toEqual({});
});
