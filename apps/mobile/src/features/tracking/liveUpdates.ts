import type { BusEta, BusPosition, LiveBus, TripStatusChange } from '@devbus/shared';

/** Each takes the buses of one route and returns them with one event applied. */

export function applyPosition(buses: LiveBus[], position: BusPosition) {
  return buses.map((bus) => (bus.position.tripId === position.tripId ? { ...bus, position } : bus));
}

export function applyEta(buses: LiveBus[], { tripId, etas }: BusEta) {
  return buses.map((bus) => {
    if (bus.position.tripId !== tripId) return bus;
    // A stop that is no longer ahead was just passed, at about its last predicted time.
    const passed = Object.entries(bus.etas).filter(([stopId]) => !(stopId in etas));
    return { ...bus, etas, passedAt: { ...bus.passedAt, ...Object.fromEntries(passed) } };
  });
}

export function applyStatus(buses: LiveBus[], { tripId, status }: TripStatusChange) {
  if (status === 'completed' || status === 'cancelled') {
    return buses.filter((bus) => bus.position.tripId !== tripId);
  }
  return buses.map((bus) => (bus.position.tripId === tripId ? { ...bus, status } : bus));
}
