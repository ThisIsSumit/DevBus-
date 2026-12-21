import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import type { Sample } from './fixtures/simulate';
import { merge, type Bus } from './merge';
import { follow, type Rider } from './riders';
import { agreed, watchRiders, type Watch } from './watch';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const road = { sign: 1 as const, lengthM: 40_000 };

const rider = (at: number, along: number): Rider => ({
  at,
  along,
  speed: 0,
  accuracyM: 10,
  trust: 0.5,
  furthest: along,
});
const bus = (at: number, along: number, sharers = 2): Bus => ({
  at,
  along,
  speed: 0,
  sharers,
  trusted: sharers,
  confidence: 0.8,
});

/** One check every 20 s. `away` is how far rider b is from the bus. */
function ride(minutes: number, away: (at: number) => number, watch: Record<string, Watch> = {}) {
  const flagged: string[][] = [];
  for (let at = 0; at <= minutes * MINUTE; at += 20 * SECOND) {
    const riders = { a: rider(at, 5000), b: rider(at, 5000 + away(at)) };
    flagged.push(watchRiders(watch, riders, bus(at, 5000), road));
  }
  return { flagged: flagged.flat(), watch };
}

describe('watching the riders of a bus', () => {
  it('flags a rider who stays more than 300 m away for over a minute, once', () => {
    const { flagged, watch } = ride(5, () => 301);
    expect(flagged).toEqual(['b']);
    expect(watch.b?.flagged).toBe(true);
  });

  it('forgives a rider who is away for a minute or less', () => {
    expect(ride(5, (at) => (at < MINUTE ? 400 : 0)).flagged).toEqual([]);
    // Away again counts from the start.
    expect(ride(5, (at) => (at % (2 * MINUTE) < MINUTE ? 400 : 0)).flagged).toEqual([]);
    expect(ride(5, () => 300).flagged).toEqual([]);
  });

  it('does not judge a place that is no longer recent', () => {
    const watch: Record<string, Watch> = {};
    const riders = { a: rider(10 * MINUTE, 5000), b: rider(0, 9000) };
    for (const at of [8, 9, 10].map((minute) => minute * MINUTE)) {
      riders.a = rider(at, 5000);
      expect(watchRiders(watch, riders, bus(at, 5000, 1), road)).toEqual([]);
    }
  });

  it('lets trust rise for riders who agreed with another for 5 minutes, flagged ones not', () => {
    expect(agreed(ride(5, () => 0).watch.a!)).toBe(true);
    expect(agreed(ride(4, () => 0).watch.a!)).toBe(false);
    const { watch } = ride(5, (at) => (at > 3 * MINUTE ? 500 : 0));
    expect(agreed(watch.a!)).toBe(true);
    expect(agreed(watch.b!)).toBe(false);
  });

  it('never lets a rider alone, or one from a mock-location app, agree', () => {
    const alone: Record<string, Watch> = {};
    for (let at = 0; at <= 6 * MINUTE; at += 20 * SECOND) {
      watchRiders(alone, { a: rider(at, 5000) }, bus(at, 5000, 1), road);
    }
    expect(agreed(alone.a!)).toBe(false);
    expect(agreed(ride(6, () => 0, { b: { mocked: true } }).watch.b!)).toBe(false);
  });
});

describe('on the recorded trip', () => {
  const recording = JSON.parse(
    readFileSync(new URL('fixtures/una-trip.json', import.meta.url), 'utf8'),
  ) as Sample[];

  it('flags nobody, though a phone jumps, loses its way and its network, and both agree', () => {
    const riders: Record<string, Rider> = {};
    const watch: Record<string, Watch> = {};
    const flagged: string[] = [];
    let before: Pick<Bus, 'at' | 'along'> | undefined;
    for (const samples of Map.groupBy(recording, ({ sentAt }) => sentAt).values()) {
      for (const sample of samples) {
        const placed = {
          at: sample.at * SECOND,
          along: sample.along,
          // match.ts measures this from the road; the recording only says which points are off it.
          off: sample.expect === 'offRoad' ? 120 : 5,
          accuracyM: sample.accuracyM,
          speed: sample.speed,
        };
        const { rider } = follow(riders[sample.rider], placed, 0.5, 1);
        if (rider) riders[sample.rider] = rider;
      }
      const bus = merge(Object.values(riders), { ...road, before });
      if (!bus) continue;
      before = { at: bus.at, along: bus.along };
      flagged.push(...watchRiders(watch, riders, bus, road));
    }
    expect(flagged).toEqual([]);
    expect(agreed(watch.anil!)).toBe(true);
    expect(agreed(watch.meera!)).toBe(true);
  });
});
