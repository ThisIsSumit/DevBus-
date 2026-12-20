import type { FastifyPluginAsync } from 'fastify';

import { signedIn } from '../../plugins/auth';
import { joinBody, tripParams } from './schema';
import { getImpact, joinTrip, leaveTrip } from './service';

export const tripRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('onRequest', signedIn);

  app.post('/trips/join', async (request) =>
    joinTrip(request.user.sub, joinBody.parse(request.body)),
  );
  app.post('/trips/:id/leave', async (request) =>
    leaveTrip(request.user.sub, tripParams.parse(request.params).id),
  );
  app.get('/me/impact', async (request) => getImpact(request.user.sub));
};
