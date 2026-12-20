import { idParams, locationBatch } from '@devbus/shared';
import type { FastifyPluginAsync } from 'fastify';

import { parse } from '../../errors';
import { signedIn } from '../../plugins/auth';
import { addPoints } from './service';

export const pointRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('onRequest', signedIn);

  app.post('/trips/:id/points', async (request) =>
    addPoints(
      request.user.sub,
      parse(idParams, request.params).id,
      parse(locationBatch, request.body),
    ),
  );
};
