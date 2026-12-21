import { describe, expect, it } from 'vitest';

import { follow, type Placed, type Rider, type Sign, type Verdict } from './riders';

const SECOND = 1000;
const TRUST = 0.5;

/** One point every 20 s at these places, and what was made of each. */
function drive(places: (number | Partial<Placed>)[], sign: Sign = 1) {
  let rider: Rider | undefined;
  const verdicts: Verdict[] = [];
  places.forEach((place, n) => {
    const point: Placed = {
      at: n * 20 * SECOND,
      along: 0,
      off: 5,
      accuracyM: 10,
      speed: 10,
      ...(typeof place === 'number' ? { along: place } : place),
    };
    const step = follow(rider, point, TRUST, sign);
    rider = step.rider;
    verdicts.push(step.verdict);
  });
  return { rider, verdicts };
}

describe('a rider’s points', () => {
  it('are believed up to 80 m from the road', () => {
    const { rider, verdicts } = drive([
      { along: 100, off: 80 },
      { along: 300, off: 81 },
    ]);
    expect(verdicts).toEqual(['ok', 'offRoad']);
    expect(rider?.along).toBe(100);
  });

  it('are refused when the phone itself says it goes faster than 90 km/h', () => {
    const { rider, verdicts } = drive([
      1000,
      { along: 1200, speed: 25.5 },
      { along: 1400, speed: 25 },
    ]);
    expect(verdicts).toEqual(['ok', 'tooFast', 'ok']);
    expect(rider?.along).toBe(1400);
  });

  it('may go back 150 m, as the GPS does, but no further', () => {
    expect(drive([1000, 860]).verdicts).toEqual(['ok', 'ok']);
    expect(drive([1000, 840]).verdicts).toEqual(['ok', 'backwards']);
  });

  it('may not go back in small steps either', () => {
    expect(drive([1000, 900, 800, 700]).verdicts).toEqual(['ok', 'ok', 'backwards', 'backwards']);
  });

  it('count the other way round on a bus that comes back', () => {
    expect(drive([5000, 4800, 4600], -1).verdicts).toEqual(['ok', 'ok', 'ok']);
    expect(drive([5000, 5200], -1).verdicts).toEqual(['ok', 'backwards']);
  });

  it('cannot be faster than 90 km/h', () => {
    // 500 m in 20 s is 90 km/h. Both points may be 10 m off.
    expect(drive([0, 520]).verdicts).toEqual(['ok', 'ok']);
    expect(drive([0, 530]).verdicts).toEqual(['ok', 'tooFast']);
  });

  it('go on as before after one jump', () => {
    const { rider, verdicts } = drive([0, 200, 3000, 600, 800]);
    expect(verdicts).toEqual(['ok', 'ok', 'tooFast', 'ok', 'ok']);
    expect(rider?.along).toBe(800);
  });

  it('are believed again when the first one was the wrong one', () => {
    const { rider, verdicts } = drive([9000, 1000, 1200, 1400, 1600]);
    expect(verdicts).toEqual(['ok', 'backwards', 'backwards', 'ok', 'ok']);
    expect(rider?.along).toBe(1600);
  });

  it('are not believed on a bus that goes the other way', () => {
    const { verdicts } = drive([9000, 8800, 8600, 8400, 8200, 8000]);
    expect(verdicts.slice(1)).toEqual(Array(5).fill('backwards'));
  });

  it('are no news when they come late', () => {
    const { rider, verdicts } = drive([
      { at: 60 * SECOND, along: 900 },
      { at: 0, along: 100 },
    ]);
    expect(verdicts).toEqual(['ok', 'late']);
    expect(rider?.along).toBe(900);
  });

  it('give a speed, also when the phone has none', () => {
    expect(drive([0, { along: 200, speed: null }]).rider?.speed).toBe(10);
  });
});
