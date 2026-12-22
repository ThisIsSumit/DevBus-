import { type BusPosition, type LiveBus, type Room, type Route } from '@devbus/shared';

import { measure, pointAlong } from '../../lib/geo';
import { queryClient } from '../../lib/queryClient';
import { YOUR_STOP_ID } from '../../stores/mapSelection';
import type { LiveListener, LiveService } from '../tracking/api/liveService';
import { routesQuery } from '../tracking/queries';

/** As often as the server sends a moving bus. */
const UPDATE_MS = 15_000;
/** 36 km/h, a hill bus on a good stretch. */
const SPEED = 10;
/** Ten buses on the map: two on each of the first five routes. */
const ROUTES = 5;
/** Each bus drives over this stretch around your stop, in view at the home zoom, then starts again. */
const STRETCH = 5000;
/** How far along the stretch each of a route's two buses is at first. */
const PHASES = [0.2, 0.65];

type Track = { route: Route; at: number[]; centre: number; length: number };

/**
 * Profiling builds only: ten buses that drive near your stop and send updates as the server would,
 * so the map can be measured with the same load on every phone. Routes come from the API, or the
 * copy on the phone.
 */
export class SimulatedLiveService implements LiveService {
  private readonly started = Date.now();

  async getLiveBuses(routeId: string) {
    const track = await this.track(routeId);
    return track ? this.buses(track) : [];
  }

  subscribe(room: Room, listener: LiveListener) {
    if (!room.startsWith('route:')) return () => undefined;
    const routeId = room.slice('route:'.length);
    const timer = setInterval(() => {
      void this.track(routeId).then((track) => {
        if (!track) return;
        for (const bus of this.buses(track)) {
          listener['bus.position']?.(bus.position);
          listener['bus.eta']?.({ tripId: bus.position.tripId, etas: bus.etas, delayS: 0 });
        }
      });
    }, UPDATE_MS);
    return () => clearInterval(timer);
  }

  private async track(routeId: string): Promise<Track | undefined> {
    const routes = await queryClient.ensureQueryData(routesQuery);
    const route = routes.slice(0, ROUTES).find(({ id }) => id === routeId);
    if (!route) return undefined;
    const at = measure(route.shape);
    const length = at.at(-1) ?? 0;
    const yours = route.stops.find(({ id }) => id === YOUR_STOP_ID)?.distanceAlongM ?? 0;
    return { route, at, centre: yours, length };
  }

  private buses({ route, at, centre, length }: Track): LiveBus[] {
    const now = Date.now();
    const driven = ((now - this.started) / 1000) * SPEED;
    const from = Math.max(0, centre - STRETCH / 2);
    const to = Math.min(length, centre + STRETCH / 2);
    return PHASES.map((phase, index) => {
      const outbound = index === 0;
      const along = (driven + phase * STRETCH) % (to - from);
      const distanceAlong = outbound ? from + along : to - along;
      const place = pointAlong(route.shape, at, distanceAlong);
      const tripId = `profile-${route.id}-${index}`;
      const position: BusPosition = {
        tripId,
        lat: place.lat,
        lng: place.lng,
        heading: place.heading,
        distanceAlong,
        speed: SPEED,
        sharers: 2,
        trusted: 2,
        confidence: 0.9,
        updatedAt: new Date(now).toISOString(),
      };
      const etas = Object.fromEntries(
        route.stops
          .filter(({ distanceAlongM }) =>
            outbound ? distanceAlongM > distanceAlong : distanceAlongM < distanceAlong,
          )
          .map(({ id, distanceAlongM }) => [
            id,
            new Date(now + (Math.abs(distanceAlongM - distanceAlong) / SPEED) * 1000).toISOString(),
          ]),
      );
      return {
        routeId: route.id,
        scheduledTripId: tripId,
        direction: outbound ? 'outbound' : 'inbound',
        status: 'live',
        fullness: null,
        breakdown: false,
        position,
        etas,
        delayS: 0,
        passedAt: {},
      };
    });
  }
}
