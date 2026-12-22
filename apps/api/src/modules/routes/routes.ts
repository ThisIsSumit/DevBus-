import { idParams } from '@devbus/shared';
import type { FastifyPluginAsync } from 'fastify';

import { parse } from '../../errors';
import { getRoute, getRouteLive, getTimetable, listRoutes } from './service';

/** Asked by every phone that opens the app, many of them behind one address of a mobile network. */
const LIVE_PER_MINUTE = 600;

export const routeRoutes: FastifyPluginAsync = async (app) => {
  app.get('/routes', async () => listRoutes(app.db));
  app.get('/timetable', async () => getTimetable(app.db));
  app.get('/routes/:id', async (request) => getRoute(app.db, parse(idParams, request.params).id));
  app.get(
    '/routes/:id/live',
    { config: { rateLimit: { max: LIVE_PER_MINUTE } } },
    async (request) =>
      getRouteLive(app.db, app.redis, parse(idParams, request.params).id, Date.now()),
  );
};
