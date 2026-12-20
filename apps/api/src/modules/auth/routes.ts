import { sendCodeBody, verifyCodeBody } from '@devbus/shared';
import type { FastifyPluginAsync } from 'fastify';

import { parse } from '../../errors';

import { sendCode, verifyCode } from './service';

export const authRoutes: FastifyPluginAsync = async (app) => {
  // Each code costs an SMS, so this is stricter than the general limit.
  const limit = { config: { rateLimit: { max: 5, timeWindow: '10 minutes' } } };

  app.post('/auth/otp', limit, async (request, reply) => {
    await sendCode(parse(sendCodeBody, request.body));
    return reply.code(204).send();
  });
  app.post('/auth/verify', limit, async (request) =>
    verifyCode(parse(verifyCodeBody, request.body)),
  );
};
