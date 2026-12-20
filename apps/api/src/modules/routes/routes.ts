import { idParams } from '@devbus/shared';
import type { FastifyPluginAsync } from 'fastify';

import { parse } from '../../errors';
import { getLiveBuses, getRoute, listRoutes } from './service';

export const routeRoutes: FastifyPluginAsync = async (app) => {
  app.get('/routes', async () => listRoutes(app.db));
  app.get('/routes/:id', async (request) => getRoute(app.db, parse(idParams, request.params).id));
  app.get('/routes/:id/live', async (request) => getLiveBuses(parse(idParams, request.params).id));
};
