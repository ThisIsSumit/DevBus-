import { randomUUID } from 'node:crypto';

import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import Fastify from 'fastify';

import type { Env } from './env';
import { handleErrors, handleNotFound } from './errors';
import { healthRoute } from './health';
import { loggerOptions } from './logger';
import { adminPage, adminRoutes } from './modules/admin/routes';
import { alertRoutes } from './modules/alerts/routes';
import { authRoutes } from './modules/auth/routes';
import { conductorRoutes } from './modules/conductor/routes';
import { deviceRoutes } from './modules/devices/routes';
import { pointRoutes } from './modules/points/routes';
import { reportRoutes } from './modules/reports/routes';
import { routeRoutes } from './modules/routes/routes';
import { stopRoutes } from './modules/stops/routes';
import { tripRoutes } from './modules/trips/routes';
import { authPlugin } from './plugins/auth';
import { dbPlugin } from './plugins/db';
import { rateLimitPlugin } from './plugins/rate-limit';
import { redisPlugin } from './plugins/redis';
import { createSmsProvider, type SmsProvider } from './sms';

/** The whole API without listening on a port, so tests can call it directly. */
export async function buildApp(env: Env, sms?: SmsProvider) {
  const app = Fastify({
    logger: loggerOptions(env),
    trustProxy: (_address, hop) => hop < env.TRUST_PROXY,
    genReqId: () => randomUUID(),
  });
  handleErrors(app);
  // To find a request someone reports in the logs.
  app.addHook('onRequest', async (request, reply) => {
    reply.header('x-request-id', request.id);
  });

  await app.register(helmet);
  await app.register(cors, {
    origin: env.CORS_ORIGINS,
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    exposedHeaders: ['x-request-id'],
  });
  await app.register(dbPlugin, { url: env.DATABASE_URL });
  await app.register(redisPlugin, { url: env.REDIS_URL });
  await app.register(authPlugin, { secret: env.JWT_SECRET });
  await app.register(rateLimitPlugin);
  handleNotFound(app);

  await app.register(healthRoute);
  await app.register(adminPage);
  await app.register(
    async (v1) => {
      await v1.register(authRoutes, {
        phoneSalt: env.PHONE_SALT,
        sms: sms ?? createSmsProvider(env, app.log),
      });
      await v1.register(routeRoutes);
      await v1.register(stopRoutes);
      await v1.register(tripRoutes);
      await v1.register(pointRoutes);
      await v1.register(alertRoutes);
      await v1.register(deviceRoutes);
      // The secret of the phone numbers also hides the PINs.
      await v1.register(conductorRoutes, { pinSalt: env.PHONE_SALT });
      await v1.register(reportRoutes);
      await v1.register(adminRoutes);
    },
    { prefix: '/v1' },
  );
  return app;
}
