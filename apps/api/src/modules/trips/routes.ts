import { idParams, joinBody } from '@devbus/shared';
import type { FastifyPluginAsync } from 'fastify';

import { parse } from '../../errors';
import { signedIn } from '../../plugins/auth';
import { getImpact, joinTrip, leaveTrip } from './service';

export const tripRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('onRequest', signedIn);

  app.post('/trips/join', async (request) =>
    joinTrip(request.user.sub, parse(joinBody, request.body)),
  );
  app.post('/trips/:id/leave', async (request) =>
    leaveTrip(request.user.sub, parse(idParams, request.params).id),
  );
  app.get('/me/impact', async (request) => getImpact(request.user.sub));
};
