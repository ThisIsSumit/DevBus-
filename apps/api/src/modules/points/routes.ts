import { idParams, locationBatch } from '@devbus/shared';
import type { FastifyPluginAsync, FastifyRequest } from 'fastify';

import { parse } from '../../errors';
import { signedIn } from '../../plugins/auth';

import { addPoints } from './service';

export const pointRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('onRequest', signedIn);

  // Per rider: everyone on a bus can share one address of the mobile network.
  const perRider = {
    max: 60,
    timeWindow: '1 minute',
    hook: 'preHandler' as const,
    keyGenerator: (request: FastifyRequest) => request.user.sub,
  };
  app.post('/trips/:id/points', { config: { rateLimit: perRider } }, async (request, reply) => {
    const { id } = parse(idParams, request.params);
    await addPoints(app, request.user.sub, id, parse(locationBatch, request.body));
    return reply.code(204).send();
  });
};
