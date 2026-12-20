import type { Route, ScheduledArrival } from '@devbus/shared';

/** Routes and timetable: the mock now, the REST API later. */
export interface TransitService {
  /** GET /routes, with each route's shape and stops. */
  getRoutes(): Promise<Route[]>;
  /** The timetable part of GET /stops/{id}/arrivals: the next 24 hours, soonest first. */
  getScheduledArrivals(stopId: string): Promise<ScheduledArrival[]>;
}
