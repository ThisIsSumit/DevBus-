import fp from 'fastify-plugin';
import { Redis } from 'ioredis';

declare module 'fastify' {
  interface FastifyInstance {
    redis: Redis;
  }
}

export const redisPlugin = fp<{ url: string }>(async (app, { url }) => {
  // Without the offline queue, commands fail at once while Redis is down instead of hanging.
  const redis = new Redis(url, { enableOfflineQueue: false, maxRetriesPerRequest: 1 });
  redis.on('error', (error) => app.log.error(error, 'Redis'));
  app.decorate('redis', redis);
  app.addHook('onClose', async () => redis.disconnect());
});
