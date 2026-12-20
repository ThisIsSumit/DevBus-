import type { Direction, Route } from '@devbus/shared';

const DWELL_MS = 20_000;
/** Hill-road speeds, one per stretch between stops, then repeated. */
const SPEEDS_KMH = [38, 34, 42, 36, 40];

/** When a bus reaches and leaves one stop, in milliseconds after it set off. */
export type Call = { stopId: string; distance: number; arrive: number; depart: number };

/** The whole trip worked out in advance, so a bus's place depends only on the time. */
export function planJourney(route: Route, direction: Direction): Call[] {
  const stops = direction === 'outbound' ? route.stops : [...route.stops].reverse();
  const calls: Call[] = [];

  stops.forEach(({ id, distanceAlongM }, index) => {
    const previous = calls.at(-1);
    const arrive = previous
      ? previous.depart +
        (Math.abs(distanceAlongM - previous.distance) / speedOfStretch(index - 1)) * 1000
      : 0;
    const passesThrough = index > 0 && index < stops.length - 1;
    calls.push({
      stopId: id,
      distance: distanceAlongM,
      arrive,
      depart: arrive + (passesThrough ? DWELL_MS : 0),
    });
  });
  return calls;
}

/** Metres along the shape and metres per second, `elapsed` ms after setting off. */
export function placeAt(calls: Call[], elapsed: number) {
  const next = calls.findIndex((call) => call.arrive > elapsed);
  const from = calls.at(next === -1 ? -1 : next - 1);
  const to = calls[next];
  if (!from) throw new Error('The bus has not set off');
  if (!to || elapsed <= from.depart) return { distance: from.distance, speed: 0 };

  const part = (elapsed - from.depart) / (to.arrive - from.depart);
  return {
    distance: from.distance + (to.distance - from.distance) * part,
    speed: speedOfStretch(next - 1),
  };
}

function speedOfStretch(index: number) {
  return (SPEEDS_KMH[index % SPEEDS_KMH.length] ?? 38) / 3.6;
}
