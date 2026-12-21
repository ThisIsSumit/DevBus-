import { describe, expect, it } from 'vitest';

import { DWELL_S, passedBetween, predict, remember, speedOf, type History } from './predict';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const START = Date.parse('2026-01-17T04:00:00Z');
const stops = [0, 3500, 7000].map((along, n) => ({ stopId: `s${n}`, along }));
const nothingLearned: History = () => undefined;
const after = (times: [string, number][]) =>
  Object.fromEntries(times.map(([stopId, time]) => [stopId, (time - START) / SECOND]));

describe('predict', () => {
  it('takes 35 km/h with the halts where nothing is learned, in either direction', () => {
    // 3.5 km at 35 km/h are 360 s, of which 30 are the halt at the stop.
    const at = (along: number, sign: 1 | -1) =>
      after(predict({ stops, bus: { at: START, along }, sign, history: nothingLearned }));
    expect(at(0, 1)).toEqual({ s1: 330, s2: 330 + DWELL_S + 330 });
    expect(at(3500, -1)).toEqual({ s0: 330 });
    expect(at(1750, 1)).toEqual({ s1: 165, s2: 165 + DWELL_S + 330 });
  });

  it('uses the learned time of each stretch', () => {
    const history: History = (from, to) => (from === 's0' && to === 's1' ? 630 : undefined);
    const times = after(predict({ stops, bus: { at: START, along: 0 }, sign: 1, history }));
    expect(times).toEqual({ s1: 600, s2: 600 + DWELL_S + 330 });
  });

  it("counts the bus's own speed most for the road just ahead", () => {
    const bus = { at: START, along: 0 };
    const usual = after(predict({ stops, bus, sign: 1, history: nothingLearned }));
    const fast = after(predict({ stops, bus, sign: 1, history: nothingLearned, liveSpeed: 15 }));
    const gainNear = usual.s1! - fast.s1!;
    const gainFar = usual.s2! - fast.s2! - gainNear;
    expect(gainNear).toBeGreaterThan(0);
    expect(gainFar).toBeGreaterThan(0);
    expect(gainFar).toBeLessThan(gainNear);
  });

  it('does not wait for ever for a bus that stands still', () => {
    const bus = { at: START, along: 0 };
    const standing = after(predict({ stops, bus, sign: 1, history: nothingLearned, liveSpeed: 0 }));
    // 3.5 km, 70 % of it at 10 km/h: well under an hour, more than the usual 5.5 minutes.
    expect(standing.s1).toBeGreaterThan(330);
    expect(standing.s1).toBeLessThan(30 * 60);
  });
});

describe('the speed of the last 5 minutes', () => {
  const at = (minutes: number, along: number) => ({ at: START + minutes * MINUTE, along });

  it('keeps 5 minutes of places', () => {
    let track = remember(undefined, at(0, 0));
    for (const minute of [1, 2, 3, 4, 5, 6]) track = remember(track, at(minute, minute * 600));
    expect(track.map(({ at: time }) => (time - START) / MINUTE)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('needs a minute of them', () => {
    expect(speedOf([at(0, 0), at(0.5, 300)], 1)).toBeUndefined();
    expect(speedOf([at(0, 0), at(2, 1200)], 1)).toBe(10);
    expect(speedOf([at(0, 1200), at(2, 0)], -1)).toBe(10);
  });
});

it('tells when the bus went by the stops between two places', () => {
  const at = (minutes: number, along: number) => ({ at: START + minutes * MINUTE, along });
  const clock = (minutes: number) => START + minutes * MINUTE;
  expect(passedBetween(stops, at(0, 3000), at(4, 4000), 1)).toEqual({ s1: clock(2) });
  expect(passedBetween(stops, at(0, 4000), at(4, 3000), -1)).toEqual({ s1: clock(2) });
  expect(passedBetween(stops, at(0, 3600), at(4, 4000), 1)).toEqual({});
  // The place before was the wrong one, and the bus is put back.
  expect(passedBetween(stops, at(0, 4000), at(4, 3000), 1)).toEqual({});
});
