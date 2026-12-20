import { refreshBody, sendCodeBody, verifyCodeBody } from '@devbus/shared';
import type { FastifyPluginAsync } from 'fastify';

import { parse } from '../../errors';
import { signedIn } from '../../plugins/auth';
import type { SmsProvider } from '../../sms';

import { authService } from './service';

type Options = { phoneSalt: string; sms: SmsProvider };

export const authRoutes: FastifyPluginAsync<Options> = async (app, options) => {
  const auth = authService(app, options);
  // Per address, against someone trying many numbers. Each number has a stricter limit of its own,
  // but a mobile network can put many riders behind one address.
  const limit = { config: { rateLimit: { max: 30, timeWindow: '10 minutes' } } };

  app.post('/auth/otp', limit, async (request, reply) => {
    await auth.sendCode(parse(sendCodeBody, request.body));
    return reply.code(204).send();
  });
  app.post('/auth/verify', limit, async (request) =>
    auth.verifyCode(parse(verifyCodeBody, request.body)),
  );
  app.post('/auth/refresh', async (request) =>
    auth.refresh(parse(refreshBody, request.body).refreshToken),
  );

  app.delete('/me', { onRequest: signedIn }, async (request, reply) => {
    await auth.deleteAccount(request.user.sub);
    return reply.code(204).send();
  });
};
