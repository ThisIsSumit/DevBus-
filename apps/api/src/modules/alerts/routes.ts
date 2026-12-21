import { alertBody, alertChange, idParams, snoozeBody } from '@devbus/shared';
import type { FastifyPluginAsync } from 'fastify';

import { parse } from '../../errors';
import { signedIn } from '../../plugins/auth';
import { createAlert, deleteAlert, listAlerts, setAlertEnabled, snoozeAlert } from './service';

export const alertRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('onRequest', signedIn);

  app.get('/alerts', async (request) => listAlerts(app.db, request.user.sub));
  app.post('/alerts', async (request) =>
    createAlert(app.db, request.user.sub, parse(alertBody, request.body)),
  );
  app.patch('/alerts/:id', async (request) =>
    setAlertEnabled(
      app.db,
      request.user.sub,
      parse(idParams, request.params).id,
      parse(alertChange, request.body).enabled,
    ),
  );
  app.post('/alerts/:id/snooze', async (request) =>
    snoozeAlert(
      app.db,
      app.redis,
      request.user.sub,
      parse(idParams, request.params).id,
      parse(snoozeBody, request.body),
    ),
  );
  app.delete('/alerts/:id', async (request, reply) => {
    await deleteAlert(app.db, request.user.sub, parse(idParams, request.params).id);
    return reply.code(204).send();
  });
};
