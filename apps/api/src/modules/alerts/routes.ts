import { alertBody, idParams } from '@devbus/shared';
import type { FastifyPluginAsync } from 'fastify';

import { parse } from '../../errors';
import { signedIn } from '../../plugins/auth';
import { createAlert, deleteAlert } from './service';

export const alertRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('onRequest', signedIn);

  app.post('/alerts', async (request) =>
    createAlert(request.user.sub, parse(alertBody, request.body)),
  );
  app.delete('/alerts/:id', async (request) =>
    deleteAlert(request.user.sub, parse(idParams, request.params).id),
  );
};
