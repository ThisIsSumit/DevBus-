import type { LiveBus, Route, RouteStop } from '@devbus/shared';

import { isLowConfidence } from '../tracking/arrivals';

export type StopOnTrip = {
  stop: RouteStop;
  passed: boolean;
  /** When it came by, or is due. Milliseconds since 1970; missing when the server never said. */
  time?: number;
};

/** The stops in the order this bus reaches them. */
export function stopsOnTrip(route: Route, bus: LiveBus): StopOnTrip[] {
  const stops = bus.direction === 'outbound' ? route.stops : [...route.stops].reverse();
  return stops.map((stop) => {
    const eta = bus.etas[stop.id];
    const time = eta ?? bus.passedAt[stop.id];
    return { stop, passed: !eta, time: time ? Date.parse(time) : undefined };
  });
}

export type Destination = StopOnTrip & { reason: 'arrives' | 'leftYours' | 'lastStop' };

/** Where the countdown runs to: your stop, or the last one when the bus is not coming to you. */
export function destinationOf(stops: StopOnTrip[], yourStopId: string): Destination | undefined {
  const yours = stops.find(({ stop }) => stop.id === yourStopId);
  if (yours && !yours.passed) return { ...yours, reason: 'arrives' };
  const last = stops.at(-1);
  return last && { ...last, reason: yours ? 'leftYours' : 'lastStop' };
}

const HIGH_CONFIDENCE = 0.8;

export function confidenceLevel(bus: LiveBus) {
  if (isLowConfidence(bus)) return 'low';
  return bus.position.confidence >= HIGH_CONFIDENCE ? 'high' : 'medium';
}

/** "06:58", and "1:05:00" from an hour up. */
export function formatCountdown(milliseconds: number) {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  const two = (value: number) => String(value).padStart(2, '0');
  const hours = Math.floor(seconds / 3600);
  const rest = `${two(Math.floor(seconds / 60) % 60)}:${two(seconds % 60)}`;
  return hours > 0 ? `${hours}:${rest}` : rest;
}
