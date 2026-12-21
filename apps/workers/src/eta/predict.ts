import { rideMs } from '@devbus/shared';

import type { Sign } from '../location/riders';

/** A stop, in metres from the start of the route's shape. */
export type RouteStop = { stopId: string; along: number };
export type Place = { at: number; along: number };

/**
 * Seconds a bus usually takes from passing one stop to passing the next, the halt counted in, at
 * the hour of the week of `at`. Undefined when too little is known.
 */
export type History = (fromStopId: string, toStopId: string, at: number) => number | undefined;

/** The usual halt at a stop. Phones save a point every 20 to 40 s: too few to learn it yet. */
export const DWELL_S = 30;
/** Live speed is kept between these: a bus waiting at a light is not going to stand for hours. */
const SLOWEST = 10 / 3.6;
const FASTEST = 60 / 3.6;
/** How much the bus's own speed counts right where it is. Further on, the history counts more. */
const LIVE_SHARE = 0.7;
const LIVE_REACH_M = 5000;
/** The speed of the last 5 minutes, once a minute of it is known. */
export const TRACK_MS = 5 * 60_000;
const SHORTEST_TRACK_MS = 60_000;

type Prediction = {
  /** Every stop of the route. */
  stops: RouteStop[];
  bus: Place;
  sign: Sign;
  /** Metres per second over the last 5 minutes: see speedOf. */
  liveSpeed?: number;
  history: History;
};

/**
 * When the bus reaches each stop ahead, in milliseconds since 1970, in the order it gets there.
 * Each stretch of road takes its length at a blend of the bus's own speed and the usual speed of
 * that stretch, and each stop on the way a halt of DWELL_S.
 */
export function predict({ stops, bus, sign, liveSpeed, history }: Prediction) {
  const inOrder = [...stops].sort((a, b) => (a.along - b.along) * sign);
  const ahead = inOrder.filter(({ along }) => (along - bus.along) * sign > 0);
  let from = inOrder.findLast(({ along }) => (along - bus.along) * sign <= 0);
  const live = liveSpeed === undefined ? undefined : clamp(liveSpeed, SLOWEST, FASTEST);

  let at = bus.at;
  let place = bus.along;
  let driven = 0;
  const times: [stopId: string, time: number][] = [];
  for (const stop of ahead) {
    const left = (stop.along - place) * sign;
    const whole = from ? (stop.along - from.along) * sign : left;
    const usualS = (from && history(from.stopId, stop.stopId, at)) ?? rideMs(whole) / 1000;
    // Without the halt, which comes on top below.
    const usualSpeed = whole / Math.max(usualS - DWELL_S, whole / FASTEST);
    // Pace, seconds a metre, so a stretch at two speeds takes the time each half needs.
    const share =
      live === undefined ? 0 : LIVE_SHARE * Math.exp(-(driven + left / 2) / LIVE_REACH_M);
    const pace = share / (live ?? 1) + (1 - share) / usualSpeed;

    at += left * pace * 1000;
    times.push([stop.stopId, Math.round(at)]);
    at += DWELL_S * 1000;
    driven += left;
    place = stop.along;
    from = stop;
  }
  return times;
}

/** The places of the bus in the last 5 minutes, with a new one. */
export function remember(track: Place[] = [], place: Place) {
  return [...track.filter(({ at }) => at < place.at), place].filter(
    ({ at }) => at >= place.at - TRACK_MS,
  );
}

/** Metres per second along the road over the track, or undefined while it is too short. */
export function speedOf(track: Place[], sign: Sign) {
  const first = track[0];
  const last = track.at(-1);
  if (!first || !last || last.at - first.at < SHORTEST_TRACK_MS) return undefined;
  return Math.max((last.along - first.along) * sign, 0) / ((last.at - first.at) / 1000);
}

/** When it went by the stops between two of its places. */
export function passedBetween(stops: RouteStop[], before: Place, now: Place, sign: Sign) {
  const driven = (now.along - before.along) * sign;
  return Object.fromEntries(
    stops.flatMap(({ stopId, along }) => {
      const way = (along - before.along) * sign;
      if (way <= 0 || way > driven) return [];
      return [[stopId, Math.round(before.at + ((now.at - before.at) * way) / driven)]];
    }),
  ) as Record<string, number>;
}

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high);
