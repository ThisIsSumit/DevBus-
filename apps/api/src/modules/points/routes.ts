import type { FastifyPluginAsync } from 'fastify';

import { signedIn } from '../../plugins/auth';
import { locationBatch, pointParams } from './schema';
import { addPoints } from './service';

export const pointRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('onRequest', signedIn);

  app.post('/trips/:id/points', async (request) =>
    addPoints(
      request.user.sub,
      pointParams.parse(request.params).id,
      locationBatch.parse(request.body),
    ),
  );
};
