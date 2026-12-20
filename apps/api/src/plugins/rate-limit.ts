import rateLimit from '@fastify/rate-limit';
import fp from 'fastify-plugin';

/** Counts in Redis, so the limit holds across several API servers. */
export const rateLimitPlugin = fp(async (app) => {
  await app.register(rateLimit, {
    max: 120,
    timeWindow: '1 minute',
    redis: app.redis,
    // Let requests through while Redis is down.
    skipOnError: true,
  });
});
