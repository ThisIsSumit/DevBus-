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

type GateOptions<Data> = {
  /** Puts the updates of a route on what is shown. */
  write: (routeId: string, change: (data: Data) => Data) => void;
  /** Asks the server for a route's buses again. */
  refetch: (routeId: string) => Promise<unknown>;
  /** One redraw for all routes. */
  batch?: (work: () => void) => void;
};

/**
 * Updates of each route, kept until they are shown together. While a route's buses are asked for
 * again after a gap (without signal, or in the background), its updates wait for the answer: the
 * buses as they are now come first, and what was heard meanwhile goes on top. Otherwise the map
 * would move the buses of before a little, then put them somewhere else again.
 */
export function createUpdateGate<Data>({
  write,
  refetch,
  batch = (work) => work(),
}: GateOptions<Data>) {
  const waiting = new Map<string, ((data: Data) => Data)[]>();
  const resyncing = new Map<string, number>();

  function flush() {
    batch(() => {
      for (const [routeId, changes] of waiting) {
        if (resyncing.has(routeId)) continue;
        write(routeId, (data) => changes.reduce((current, change) => change(current), data));
        waiting.delete(routeId);
      }
    });
  }

  return {
    add(routeId: string, change: (data: Data) => Data) {
      waiting.set(routeId, [...(waiting.get(routeId) ?? []), change]);
    },
    flush,
    resync(routeId: string) {
      // Counted, as a second gap can come before the first answer.
      resyncing.set(routeId, (resyncing.get(routeId) ?? 0) + 1);
      void refetch(routeId)
        .catch(() => undefined)
        .finally(() => {
          const left = (resyncing.get(routeId) ?? 1) - 1;
          if (left > 0) resyncing.set(routeId, left);
          else resyncing.delete(routeId);
          flush();
        });
    },
  };
}
