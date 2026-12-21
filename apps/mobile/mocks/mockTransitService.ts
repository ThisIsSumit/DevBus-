import { dateOf } from '@devbus/shared';

import type { TransitService } from '../src/features/tracking/api/transitService';
import { DAY_MS, startOfDay, weekday } from '../src/lib/time';

import { planJourney } from './journey';
import { routes } from './routes';
import { scheduledTrips } from './scheduledTrips';

/** Stands in for the API in the tests. */
export const mockTransitService: TransitService = {
  async getRoutes() {
    return routes;
  },

  async getScheduledArrivals(stopId) {
    const now = Date.now();
    const today = startOfDay(now);

    return scheduledTrips
      .flatMap(({ id, routeId, direction, departTime, daysOfWeek }) => {
        const route = routes.find((candidate) => candidate.id === routeId);
        const call = route && planJourney(route, direction).find((c) => c.stopId === stopId);
        if (!call) return [];
        const [hours = 0, minutes = 0] = departTime.split(':').map(Number);
        const offset = (hours * 60 + minutes) * 60_000 + call.arrive;

        // Yesterday's late buses can still arrive after midnight.
        return [today - DAY_MS, today, today + DAY_MS]
          .filter((day) => daysOfWeek.includes(weekday(day)))
          .map((day) => ({ day, time: day + offset }))
          .filter(({ time }) => time >= now && time < now + DAY_MS)
          .map(({ day, time }) => ({ id, routeId, direction, serviceDate: dateOf(day), time }));
      })
      .sort((a, b) => a.time - b.time)
      .map(({ id, time, ...arrival }) => {
        const clock = new Date(time).toISOString();
        // The mock timetable is never late.
        return { ...arrival, scheduledTripId: id, time: clock, timetableTime: clock, delayS: null };
      });
  },
};
