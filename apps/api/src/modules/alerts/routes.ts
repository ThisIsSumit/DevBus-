import type { FastifyPluginAsync } from 'fastify';

import { signedIn } from '../../plugins/auth';
import { alertBody, alertParams } from './schema';
import { createAlert, deleteAlert } from './service';

export const alertRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('onRequest', signedIn);

  app.post('/alerts', async (request) =>
    createAlert(request.user.sub, alertBody.parse(request.body)),
  );
  app.delete('/alerts/:id', async (request) =>
    deleteAlert(request.user.sub, alertParams.parse(request.params).id),
  );
};
