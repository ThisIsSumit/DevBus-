import { idParams, joinBody, onBusAnswer } from '@devbus/shared';
import type { FastifyPluginAsync, FastifyRequest } from 'fastify';

import { parse } from '../../errors';
import { signedIn } from '../../plugins/auth';

import { getImpact } from './impact';
import { answerOnBus, joinTrip, leaveTrip, viewTrip } from './service';

export const tripRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('onRequest', signedIn);

  app.post('/trips/join', async (request) =>
    joinTrip(app.db, request.user, parse(joinBody, request.body)),
  );
  app.post('/trips/:id/leave', async (request, reply) => {
    await leaveTrip(app.db, request.user.sub, parse(idParams, request.params).id);
    return reply.code(204).send();
  });
  app.post('/trips/:id/on-bus', async (request, reply) => {
    const { id } = parse(idParams, request.params);
    await answerOnBus(app.db, request.user.sub, id, parse(onBusAnswer, request.body));
    return reply.code(204).send();
  });
  // Once a minute while the bus is open: per rider, as many share an address of the mobile network.
  app.post(
    '/trips/:id/views',
    {
      config: {
        rateLimit: {
          max: 10,
          timeWindow: '1 minute',
          hook: 'preHandler',
          keyGenerator: (request: FastifyRequest) => `views:${request.user.sub}`,
        },
      },
    },
    async (request, reply) => {
      const { id } = parse(idParams, request.params);
      await viewTrip(app.db, request.user.sub, id, Date.now());
      return reply.code(204).send();
    },
  );
  app.get('/me/impact', async (request) => getImpact(app.db, request.user.sub, Date.now()));
};
