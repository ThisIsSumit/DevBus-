import { TRUSTED } from '@devbus/shared';

import type { Rider, Sign } from './riders';

/** Only places from this long before the newest one decide where the bus is. */
const VOTES_MS = 30_000;
/** A phone on a bus that stands still reports every 40 s, or later with a weak signal. */
export const SHARING_MS = 2 * 60_000;
/** Further from the bus than this, a phone is not on it. */
const SAME_BUS_M = 300;
/** A smaller step back is the GPS, not the bus. */
const BACKWARDS_M = 150;

/** Phones that claim more are no better for it. */
const BEST_ACCURACY_M = 5;
const GOOD_ACCURACY_M = 20;
/** Even a trusted phone can be wrong. Keeps one ordinary rider below LOW_CONFIDENCE. */
const ONE_PHONE = 0.9;
/** An untrusted phone still counts a little, so a bus that only it shares has a place. */
const LEAST_TRUST = 0.01;

/** Where the riders of a trip put their bus. */
export type Bus = {
  at: number;
  along: number;
  speed: number;
  /** Riders sharing it now. */
  sharers: number;
  /** Those of them with a trust score of at least TRUSTED. */
  trusted: number;
  /** 0 to 1 */
  confidence: number;
};

/** One position out of all riders' last places: a median, so one wrong phone cannot move the bus. */
export function merge(
  riders: Rider[],
  { sign, lengthM, before }: { sign: Sign; lengthM: number; before?: Pick<Bus, 'at' | 'along'> },
): Bus | undefined {
  if (riders.length === 0) return undefined;
  const at = Math.max(...riders.map((rider) => rider.at));

  // Phones report at different times. Drive each of them on to the same moment.
  const places = riders
    .filter((rider) => at - rider.at <= SHARING_MS)
    .map((rider) => {
      const along = placeAt(rider, at, { sign, lengthM });
      const weight =
        Math.max(rider.trust, LEAST_TRUST) / Math.max(rider.accuracyM, BEST_ACCURACY_M);
      return { ...rider, along, weight };
    });
  const votes = places.filter((rider) => at - rider.at <= VOTES_MS);
  const middle = median(
    votes.map(({ along, weight }) => ({ value: along, weight })),
    before?.along,
  );
  const speed = median(votes.map((rider) => ({ value: rider.speed, weight: rider.weight })));

  const onBus = places.filter(({ along }) => Math.abs(along - middle) <= SAME_BUS_M);
  const doubt = onBus.reduce((product, { trust, accuracyM }) => {
    const accuracy = Math.min(1, GOOD_ACCURACY_M / accuracyM);
    return product * (1 - trust * accuracy * ONE_PHONE);
  }, 1);

  // A bigger step back means that the place before was wrong: see follow().
  const back = before ? (before.along - middle) * sign : 0;
  const along = before && back > 0 && back <= BACKWARDS_M ? before.along : middle;
  const trusted = onBus.filter(({ trust }) => trust >= TRUSTED).length;
  return { at, along, speed, sharers: Math.max(onBus.length, 1), trusted, confidence: 1 - doubt };
}

/** Where a rider is at a later moment, driven on at their speed. */
export function placeAt(
  rider: Pick<Rider, 'at' | 'along' | 'speed'>,
  at: number,
  { sign, lengthM }: { sign: Sign; lengthM: number },
) {
  const driven = (rider.speed * (at - rider.at)) / 1000;
  return Math.min(Math.max(rider.along + sign * driven, 0), lengthM);
}

/**
 * The value with half of the weight on each side. When two are exactly in the middle, the one closer
 * to `near`: a bus halfway between two phones that disagree would be where nobody is.
 */
export function median(values: { value: number; weight: number }[], near = -Infinity) {
  const sorted = [...values].sort((a, b) => a.value - b.value);
  const half = sorted.reduce((sum, { weight }) => sum + weight, 0) / 2;
  let sum = 0;
  for (const [index, { value, weight }] of sorted.entries()) {
    sum += weight;
    const next = sorted[index + 1];
    if (next && Math.abs(sum - half) < half * 1e-9) {
      return Math.abs(next.value - near) < Math.abs(value - near) ? next.value : value;
    }
    if (sum >= half) return value;
  }
  throw new Error('A median needs a value');
}
