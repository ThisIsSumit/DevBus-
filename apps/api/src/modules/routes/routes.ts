import type { FastifyPluginAsync } from 'fastify';

import { routeParams } from './schema';
import { getLiveBuses, getRoute, listRoutes } from './service';

export const routeRoutes: FastifyPluginAsync = async (app) => {
  app.get('/routes', async () => listRoutes());
  app.get('/routes/:id', async (request) => getRoute(routeParams.parse(request.params).id));
  app.get('/routes/:id/live', async (request) =>
    getLiveBuses(routeParams.parse(request.params).id),
  );
};
