import { reportBody } from '@devbus/shared';
import type { FastifyPluginAsync } from 'fastify';

import { parse } from '../../errors';
import { signedIn } from '../../plugins/auth';
import { createReport } from './service';

export const reportRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('onRequest', signedIn);

  app.post('/reports', async (request) =>
    createReport(request.user.sub, parse(reportBody, request.body)),
  );
};
