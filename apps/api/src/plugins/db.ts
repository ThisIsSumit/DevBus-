import { createDb, type Db } from '@devbus/db';
import fp from 'fastify-plugin';

declare module 'fastify' {
  interface FastifyInstance {
    db: Db;
  }
}

export const dbPlugin = fp<{ url: string }>(async (app, { url }) => {
  const { db, close } = createDb(url);
  app.decorate('db', db);
  app.addHook('onClose', close);
});
