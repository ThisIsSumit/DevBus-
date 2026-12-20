import {
  ConductorError,
  type ConductorService,
} from '../src/features/conductor/api/conductorService';

import { appTransit } from './appTransit';
import { departuresOf } from './departures';
import { shiftOn } from './shift';

const PIN = '1234';
const DELAY = 600;

/** Development only: accepts 1234 for every route. */
export const mockConductorService: ConductorService = {
  async verify({ pin }) {
    await new Promise((resolve) => setTimeout(resolve, DELAY));
    if (pin !== PIN) throw new ConductorError('wrongPin');
  },
  async getToday(routeId) {
    const route = (await appTransit.getRoutes()).find(({ id }) => id === routeId);
    const trips = route ? shiftOn(route, await departuresOf(appTransit, route)) : [];
    return { peopleToday: 38, trips };
  },
};
