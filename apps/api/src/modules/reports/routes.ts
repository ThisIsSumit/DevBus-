import { reportBody } from '@devbus/shared';
import type { FastifyPluginAsync, FastifyRequest } from 'fastify';

import { parse } from '../../errors';
import { signedIn } from '../../plugins/auth';
import { createTell } from '../../realtime/tell';

import { createReport } from './service';

export const reportRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('onRequest', signedIn);
  const tell = createTell(app.redis, app.log);

  // Per rider, as many on one bus share an address of the mobile network. Enough for every kind of
  // report on a few buses, too few to flood the stops ahead.
  const perRider = {
    max: 10,
    timeWindow: '10 minutes',
    hook: 'preHandler' as const,
    keyGenerator: (request: FastifyRequest) => `report:${request.user.sub}`,
  };
  app.post('/reports', { config: { rateLimit: perRider } }, async (request, reply) => {
    const body = parse(reportBody, request.body);
    const context = { db: app.db, redis: app.redis, tell };
    return reply.code(201).send(await createReport(context, request.user.sub, body));
  });
};
