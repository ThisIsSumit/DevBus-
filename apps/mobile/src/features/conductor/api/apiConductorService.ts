import { conductorVerified, dutyDay } from '@devbus/shared';

import { ApiError, signedInApi } from '../../../lib/api';
import { getSession, saveSession } from '../../../lib/session';

import { ConductorError, type ConductorService } from './conductorService';

export const apiConductorService: ConductorService = {
  async verify(body) {
    try {
      const { accessToken } = await signedInApi('/v1/conductor/verify', conductorVerified, {
        body,
      });
      // Says "conductor" now, so the phone may join buses as one.
      const current = await getSession();
      if (current) await saveSession({ ...current, accessToken });
    } catch (error) {
      if (error instanceof ApiError && error.code === 'wrong_code') {
        throw new ConductorError('wrongPin');
      }
      if (error instanceof ApiError && error.code === 'rate_limited') {
        throw new ConductorError('tooMany');
      }
      throw error;
    }
  },
  // The server knows the route from the PIN step.
  getToday: () => signedInApi('/v1/conductor/today', dutyDay),
};
