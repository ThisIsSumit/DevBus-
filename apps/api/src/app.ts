import Fastify from 'fastify';

import type { Env } from './env';
import { handleErrors } from './errors';
import { alertRoutes } from './modules/alerts/routes';
import { authRoutes } from './modules/auth/routes';
import { pointRoutes } from './modules/points/routes';
import { reportRoutes } from './modules/reports/routes';
import { routeRoutes } from './modules/routes/routes';
import { stopRoutes } from './modules/stops/routes';
import { tripRoutes } from './modules/trips/routes';
import { authPlugin } from './plugins/auth';
import { dbPlugin } from './plugins/db';
import { rateLimitPlugin } from './plugins/rate-limit';
import { redisPlugin } from './plugins/redis';

/** The whole API without listening on a port, so tests can call it directly. */
export async function buildApp(env: Env, { logger = true } = {}) {
  const app = Fastify({ logger });
  handleErrors(app);

  await app.register(dbPlugin, { url: env.DATABASE_URL });
  await app.register(redisPlugin, { url: env.REDIS_URL });
  await app.register(authPlugin, { secret: env.JWT_SECRET });
  await app.register(rateLimitPlugin);

  app.get('/health', async () => ({ ok: true }));

  await app.register(
    async (v1) => {
      await v1.register(authRoutes);
      await v1.register(routeRoutes);
      await v1.register(stopRoutes);
      await v1.register(tripRoutes);
      await v1.register(pointRoutes);
      await v1.register(alertRoutes);
      await v1.register(reportRoutes);
    },
    { prefix: '/v1' },
  );
  return app;
}
