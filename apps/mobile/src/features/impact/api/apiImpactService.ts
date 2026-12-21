import { impact, type Impact } from '@devbus/shared';

import { signedInApi } from '../../../lib/api';
import { getSession } from '../../../lib/session';

import type { ImpactService } from './impactService';

/** Only a signed-in rider can share a bus, so a guest has helped nobody yet. */
const NOTHING_YET: Impact = {
  peopleHelped: 0,
  tripsShared: 0,
  streakDays: 0,
  sharedDates: [],
  badges: [],
  lastTrip: null,
};

export const apiImpactService: ImpactService = {
  async getImpact() {
    if (!(await getSession())) return NOTHING_YET;
    return signedInApi('/v1/me/impact', impact);
  },
};
