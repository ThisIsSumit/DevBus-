import type { Route } from '@devbus/shared';
import { describe, expect, it } from 'vitest';

import { advance, roadTo, type EndReason, type Fix, type Progress } from './fixes';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
/** Degrees of latitude in a metre, along a road that runs straight north. */
const METRE = 1 / 111_195;

const stop = (id: string, distanceAlongM: number) => ({
  id,
  nameEn: id,
  nameHi: id,
  lat: 31 + distanceAlongM * METRE,
  lng: 76,
  distanceAlongM,
});
const route = {
  shape: [stop('a', 0), stop('b', 10_000)],
  stops: [stop('a', 0), stop('middle', 5000), stop('b', 10_000)],
} as unknown as Route;

const fix = (at: number, metres: number, more: Partial<Fix> = {}): Fix => ({
  at,
  lat: 31 + metres * METRE,
  lng: 76,
  accuracy: 10,
  speed: 8,
  heading: 0,
  ...more,
});

/** Runs fixes through the rules until sharing ends. */
function drive(fixes: Fix[], direction: 'outbound' | 'inbound' = 'outbound', drop = 'middle') {
  const road = roadTo(drop, route, direction);
  let progress: Progress = {};
  const saved: number[] = [];
  let ended: { at: number; reason: EndReason } | undefined;
  for (const next of fixes) {
    const step = advance(progress, next, road);
    progress = step.progress;
    if (step.save) saved.push(next.at);
    if (step.end) {
      ended = { at: next.at, reason: step.end };
      break;
    }
  }
  return { progress, saved, ended };
}

describe('which fixes become points', () => {
  it('drops those that are off by more than 50 m, or by nobody knows how much', () => {
    const fixes = [
      fix(0, 0, { accuracy: 51 }),
      fix(20 * SECOND, 200, { accuracy: null }),
      fix(40 * SECOND, 400, { accuracy: 50 }),
    ];
    expect(drive(fixes).saved).toEqual([40 * SECOND]);
  });

  it('saves one every 50 m', () => {
    const fixes = [0, 30, 60, 90, 120].map((metres, n) => fix(n * 20 * SECOND, metres));
    // 0 m, 60 m and 120 m: also within the minute after which a still bus reports itself.
    expect(drive(fixes).saved).toEqual([0, 40 * SECOND, 80 * SECOND]);
  });

  it('saves one a minute while the bus stands still', () => {
    const fixes = Array.from({ length: 10 }, (_, n) => fix(n * 20 * SECOND, n % 2));
    expect(drive(fixes).saved).toEqual([0, 60 * SECOND, 120 * SECOND, 180 * SECOND]);
  });

  it('ignores a fix that comes twice or too late', () => {
    const fixes = [fix(20 * SECOND, 0), fix(20 * SECOND, 500), fix(0, 900)];
    expect(drive(fixes).saved).toEqual([20 * SECOND]);
  });
});

describe('the drop stop', () => {
  it('ends sharing within 150 m', () => {
    const fixes = [4000, 4500, 4840, 4860].map((metres, n) => fix(n * 20 * SECOND, metres));
    expect(drive(fixes).ended).toEqual({ at: 60 * SECOND, reason: 'drop' });
  });

  it('ends it too when the bus drove past between two fixes', () => {
    const past = [4600, 5300].map((metres, n) => fix(n * 20 * SECOND, metres));
    expect(drive(past).ended?.reason).toBe('drop');
    const back = [5400, 4700].map((metres, n) => fix(n * 20 * SECOND, metres));
    expect(drive(back, 'inbound').ended?.reason).toBe('drop');
  });

  it('does not count before the bus has been away from it', () => {
    const near = [4900, 4850, 4800].map((metres, n) => fix(n * 20 * SECOND, metres));
    expect(drive(near).ended).toBeUndefined();
  });

  it('does not go by a vague fix', () => {
    const fixes = [fix(0, 4000), fix(20 * SECOND, 4950, { accuracy: 80 })];
    expect(drive(fixes).ended).toBeUndefined();
  });
});

describe('a bus that stands still', () => {
  const standing = (minutes: number, more?: (n: number) => Partial<Fix>) =>
    Array.from({ length: minutes * 3 + 1 }, (_, n) => fix(n * 20 * SECOND, n % 3, more?.(n)));

  it('ends sharing after 10 minutes', () => {
    expect(drive(standing(9)).ended).toBeUndefined();
    expect(drive(standing(12)).ended).toEqual({ at: 10 * MINUTE, reason: 'still' });
  });

  it('ends it with vague fixes too', () => {
    expect(drive(standing(12, () => ({ accuracy: 90 }))).ended?.reason).toBe('still');
  });

  it('is not one that crawls in a queue', () => {
    const fixes = Array.from({ length: 100 }, (_, n) => fix(n * 20 * SECOND, n * 10));
    expect(drive(fixes).ended).toBeUndefined();
  });

  it('is not one that drove on while the GPS was gone', () => {
    expect(drive([fix(0, 0), fix(15 * MINUTE, 2000)]).ended).toBeUndefined();
  });
});

it('knows how far along the road the bus is, and when it is not on it', () => {
  expect(drive([fix(0, 1234)]).progress.along).toBeCloseTo(1234, -1);
  expect(drive([fix(0, 1234, { lng: 76.01 })]).progress.along).toBeUndefined();
});
