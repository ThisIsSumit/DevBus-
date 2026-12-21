import { idParams, nearbyQuery } from '@devbus/shared';
import type { FastifyPluginAsync } from 'fastify';

import { parse } from '../../errors';
import { findNearby, getArrivals } from './service';

export const stopRoutes: FastifyPluginAsync = async (app) => {
  app.get('/stops/nearby', async (request) =>
    findNearby(app.db, parse(nearbyQuery, request.query)),
  );
  app.get('/stops/:id/arrivals', async (request) =>
    getArrivals(app.db, app.redis, parse(idParams, request.params).id, Date.now()),
  );
};
