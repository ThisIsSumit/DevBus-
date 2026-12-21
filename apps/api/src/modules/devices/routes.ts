import { deviceBody } from '@devbus/shared';
import type { FastifyPluginAsync } from 'fastify';

import { parse } from '../../errors';
import { signedIn } from '../../plugins/auth';
import { registerDevice } from './service';

export const deviceRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('onRequest', signedIn);

  app.post('/devices', async (request, reply) => {
    await registerDevice(app.db, request.user.sub, parse(deviceBody, request.body));
    return reply.code(204).send();
  });
};
