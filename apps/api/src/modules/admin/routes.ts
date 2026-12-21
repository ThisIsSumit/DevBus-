import type { FastifyPluginAsync } from 'fastify';

import { adminOnly } from '../../plugins/auth';

import { ADMIN_PAGE, ADMIN_SCRIPT } from './page';
import { listFlags } from './service';

/** GET /v1/admin/flags, for admins alone. */
export const adminRoutes: FastifyPluginAsync = async (app) => {
  app.get('/admin/flags', { onRequest: adminOnly }, async () => listFlags(app.db));
};

/**
 * The admin page at /admin. Open to anyone, as it holds nothing: it signs in with the phone, as the
 * app does, and only then asks for the flags. Its script is a file of its own, as the page's
 * Content-Security-Policy allows no inline script.
 */
export const adminPage: FastifyPluginAsync = async (app) => {
  app.get('/admin', async (_request, reply) =>
    reply.type('text/html; charset=utf-8').header('cache-control', 'no-store').send(ADMIN_PAGE),
  );
  app.get('/admin/admin.js', async (_request, reply) =>
    reply
      .type('text/javascript; charset=utf-8')
      .header('cache-control', 'no-store')
      .send(ADMIN_SCRIPT),
  );
};
