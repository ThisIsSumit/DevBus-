import type { Health } from '@devbus/shared';
import { sql } from 'drizzle-orm';
import type { FastifyInstance, FastifyPluginAsync } from 'fastify';

const PATIENCE_MS = 2000;

/** For Docker and uptime monitors. Not limited, as they ask often. */
export const healthRoute: FastifyPluginAsync = async (app) => {
  app.get('/health', { config: { rateLimit: false } }, async (_request, reply) => {
    const [db, redis] = await Promise.all([
      check(app, 'Database', app.db.execute(sql`select 1`)),
      check(app, 'Redis', app.redis.ping()),
    ]);
    const status = db === 'ok' && redis === 'ok' ? 'ok' : 'down';
    return reply.code(status === 'ok' ? 200 : 503).send({
      status,
      checks: { db, redis },
    } satisfies Health);
  });
};

async function check(app: FastifyInstance, name: string, answer: PromiseLike<unknown>) {
  let timer: NodeJS.Timeout | undefined;
  const tooLate = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('No answer in time')), PATIENCE_MS);
  });
  try {
    await Promise.race([answer, tooLate]);
    return 'ok';
  } catch (error) {
    app.log.warn(error, `${name} is down`);
    return 'down';
  } finally {
    clearTimeout(timer);
  }
}
