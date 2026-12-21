import { conductorPinBody, conductorVerifyBody, type ConductorVerified } from '@devbus/shared';
import type { FastifyPluginAsync } from 'fastify';

import { parse } from '../../errors';
import { adminOnly, signedIn } from '../../plugins/auth';

import { conductorToday, createPin, verifyConductor } from './service';

type Options = { pinSalt: string };

export const conductorRoutes: FastifyPluginAsync<Options> = async (app, { pinSalt }) => {
  app.post('/admin/conductor-pins', { onRequest: adminOnly }, async (request, reply) => {
    const pin = await createPin(
      app.db,
      pinSalt,
      request.user.sub,
      parse(conductorPinBody, request.body),
    );
    return reply.code(201).send(pin);
  });

  app.post(
    '/conductor/verify',
    // Per address too: one person with many accounts.
    { onRequest: signedIn, config: { rateLimit: { max: 20, timeWindow: '15 minutes' } } },
    async (request): Promise<ConductorVerified> => {
      const { sub } = request.user;
      const body = parse(conductorVerifyBody, request.body);
      const role = await verifyConductor(app.db, app.redis, pinSalt, sub, body);
      return { accessToken: app.jwt.sign({ sub, role }) };
    },
  );

  app.get('/conductor/today', { onRequest: signedIn }, async (request) =>
    conductorToday(app.db, request.user.sub, Date.now()),
  );
};
