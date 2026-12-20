import { route, stopArrivals, type Route, type ScheduledArrival } from '@devbus/shared';
import { z } from 'zod';

import { api } from '../../../lib/api';

/** Routes and timetable. */
export interface TransitService {
  /** GET /routes, with each route's shape and stops. */
  getRoutes(): Promise<Route[]>;
  /** The timetable part of GET /stops/{id}/arrivals: the next 24 hours, soonest first. */
  getScheduledArrivals(stopId: string): Promise<ScheduledArrival[]>;
}

export const transitService: TransitService = {
  getRoutes: () => api('/v1/routes', z.array(route)),
  async getScheduledArrivals(stopId) {
    const { scheduled } = await api(`/v1/stops/${stopId}/arrivals`, stopArrivals);
    return scheduled;
  },
};
