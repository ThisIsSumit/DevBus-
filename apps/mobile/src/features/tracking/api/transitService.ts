import { route, stopArrivals, type Route, type ScheduledArrival } from '@devbus/shared';
import { z } from 'zod';

import { api } from '../../../lib/api';

/** Routes and timetable. */
export interface TransitService {
  /** GET /routes, with each route's shape and stops. */
  getRoutes(): Promise<Route[]>;
  /**
   * The runs of the timetable that nobody shares, from GET /stops/{id}/arrivals: the next 24 hours,
   * soonest first, with their usual delay. Live buses come from the live service, which keeps them
   * up to date.
   */
  getScheduledArrivals(stopId: string): Promise<ScheduledArrival[]>;
}

export const transitService: TransitService = {
  getRoutes: () => api('/v1/routes', z.array(route)),
  async getScheduledArrivals(stopId) {
    const { arrivals } = await api(`/v1/stops/${stopId}/arrivals`, stopArrivals);
    return arrivals.flatMap(({ source, confidence: _level, ...arrival }) =>
      source === 'scheduled' ? [arrival] : [],
    );
  },
};
