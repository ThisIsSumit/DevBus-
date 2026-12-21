import { describe, expect, it } from 'vitest';

import { median, merge } from './merge';
import type { Rider } from './riders';

const SECOND = 1000;
const NOW = 1_000_000;
const rider = (along: number, more: Partial<Rider> = {}): Rider => ({
  at: NOW,
  along,
  speed: 10,
  accuracyM: 10,
  trust: 0.5,
  furthest: along,
  ...more,
});
const road = { sign: 1 as const, lengthM: 40_000 };

describe('median', () => {
  it('has half of the weight on each side', () => {
    const of = (...pairs: [number, number][]) =>
      median(pairs.map(([value, weight]) => ({ value, weight })));
    expect(of([3, 1], [1, 1], [2, 1])).toBe(2);
    expect(of([1, 1], [2, 1], [9, 5])).toBe(9);
    expect(of([7, 1])).toBe(7);
  });

  it('is one of two equals, the one closer to where the bus was', () => {
    const two = [
      { value: 100, weight: 1 },
      { value: 900, weight: 1 },
    ];
    expect(median(two, 200)).toBe(100);
    expect(median(two, 800)).toBe(900);
  });
});

describe('merge', () => {
  it('has no bus without riders', () => {
    expect(merge([], road)).toBeUndefined();
  });

  it('lets one wrong phone not move the bus', () => {
    const bus = merge([rider(5000), rider(5020), rider(9000)], road);
    expect(bus).toMatchObject({ along: 5020, sharers: 2 });
  });

  it('listens more to a conductor, and to the better GPS', () => {
    const conductor = rider(5200, { trust: 0.8 });
    expect(merge([rider(5000), conductor], road)?.along).toBe(5200);
    const vague = rider(5200, { trust: 0.8, accuracyM: 50 });
    expect(merge([rider(5000), vague], road)?.along).toBe(5000);
  });

  it('drives earlier places on to the same moment', () => {
    const earlier = rider(4800, { at: NOW - 20 * SECOND });
    expect(merge([rider(5000), earlier], road)?.along).toBe(5000);
    const back = { ...road, sign: -1 as const };
    expect(merge([rider(5200, { at: NOW - 20 * SECOND, trust: 0.8 }), rider(5010)], back)).toEqual(
      expect.objectContaining({ along: 5000, at: NOW }),
    );
  });

  it('leaves out places from more than 30 s before the newest', () => {
    const old = rider(1000, { at: NOW - 31 * SECOND, trust: 0.8, speed: 0 });
    expect(merge([rider(5000), old], road)).toMatchObject({ along: 5000, sharers: 1 });
  });

  it('still counts a rider who reports once a minute', () => {
    const waiting = rider(5000, { at: NOW - 60 * SECOND, speed: 0 });
    expect(merge([rider(5010, { speed: 0 }), waiting], road)?.sharers).toBe(2);
  });

  it('does not let the bus go back a little, but does when the place before was wrong', () => {
    const before = { at: NOW - 20 * SECOND, along: 5100 };
    expect(merge([rider(5000)], { ...road, before })?.along).toBe(5100);
    expect(merge([rider(4000)], { ...road, before })?.along).toBe(4000);
  });

  it('stays on the road at its end', () => {
    const late = rider(39_950, { at: NOW - 20 * SECOND, trust: 0.8 });
    expect(merge([rider(39_960), late], road)?.along).toBe(40_000);
  });

  it('counts the trusted riders on the bus', () => {
    const trusted = (...riders: Rider[]) => merge(riders, road)?.trusted;
    expect(trusted(rider(5000))).toBe(1);
    expect(trusted(rider(5000), rider(5010))).toBe(2);
    expect(trusted(rider(5000), rider(5010, { trust: 0.3 }))).toBe(1);
    // A phone in another place is not on this bus.
    expect(trusted(rider(5000), rider(9000))).toBe(1);
  });

  it('is surer of the place with more riders where the bus is', () => {
    const confidence = (...riders: Rider[]) => merge(riders, road)?.confidence ?? 0;
    expect(confidence(rider(5000), rider(5010))).toBeGreaterThan(confidence(rider(5000)));
    expect(confidence(rider(5000), rider(9000))).toBe(confidence(rider(5000)));
  });
});

describe('an untrusted rider', () => {
  it('does not count as trusted, and alone gives a bus of low confidence', () => {
    const bus = merge([rider(5000, { trust: 0 })], road);
    expect(bus).toMatchObject({ along: 5000, sharers: 1, trusted: 0, confidence: 0 });
  });

  it('cannot move a bus that trusted riders put elsewhere', () => {
    const bus = merge([rider(5000), rider(5020), rider(9000, { trust: 0, accuracyM: 5 })], road);
    // One of the two trusted riders, nowhere near the untrusted one.
    expect([5000, 5020]).toContain(bus?.along);
    expect(bus?.trusted).toBe(2);
  });
});
