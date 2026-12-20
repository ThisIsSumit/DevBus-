import type { FastifyPluginAsync } from 'fastify';

import { signedIn } from '../../plugins/auth';
import { reportBody } from './schema';
import { createReport } from './service';

export const reportRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('onRequest', signedIn);

  app.post('/reports', async (request) =>
    createReport(request.user.sub, reportBody.parse(request.body)),
  );
};
