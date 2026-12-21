import type { BusEta, BusPosition, LiveBus, TripReport, TripStatusChange } from '@devbus/shared';

/** Each takes the buses of one route and returns them with one event applied. */

export function applyPosition(buses: LiveBus[], position: BusPosition) {
  return buses.map((bus) =>
    bus.position.tripId === position.tripId && !isNewer(bus.position, position)
      ? { ...bus, position }
      : bus,
  );
}

const isNewer = (one: BusPosition, other: BusPosition) =>
  Date.parse(one.updatedAt) > Date.parse(other.updatedAt);

/**
 * The buses the API answered with. On a slow network an update can overtake the answer: then the
 * update counts, or the bus would drive back.
 */
export function keepNewer(answer: LiveBus[], shown: LiveBus[] = []) {
  return answer.map((bus) => {
    const before = shown.find(({ position }) => position.tripId === bus.position.tripId);
    if (!before || !isNewer(before.position, bus.position)) return bus;
    const { position, etas, delayS, passedAt } = before;
    return { ...bus, position, etas, delayS, passedAt };
  });
}

export function applyEta(buses: LiveBus[], { tripId, etas, delayS }: BusEta) {
  return buses.map((bus) => {
    if (bus.position.tripId !== tripId) return bus;
    // A stop that is no longer ahead was just passed, at about its last predicted time.
    const passed = Object.entries(bus.etas).filter(([stopId]) => !(stopId in etas));
    return { ...bus, etas, delayS, passedAt: { ...bus.passedAt, ...Object.fromEntries(passed) } };
  });
}

export function applyStatus(buses: LiveBus[], { tripId, status }: TripStatusChange) {
  if (status === 'completed' || status === 'cancelled') {
    return buses.filter((bus) => bus.position.tripId !== tripId);
  }
  return buses.map((bus) => (bus.position.tripId === tripId ? { ...bus, status } : bus));
}

/** What a rider told: how full the bus is, or that it broke down. */
export function applyReport(buses: LiveBus[], { tripId, type, fullness }: TripReport) {
  return buses.map((bus) => {
    if (bus.position.tripId !== tripId) return bus;
    return type === 'crowded' ? { ...bus, fullness } : { ...bus, breakdown: true };
  });
}
