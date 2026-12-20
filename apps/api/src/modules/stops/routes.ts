import type { FastifyPluginAsync } from 'fastify';

import { nearbyQuery, stopParams } from './schema';
import { findNearby, getArrivals } from './service';

export const stopRoutes: FastifyPluginAsync = async (app) => {
  app.get('/stops/nearby', async (request) => findNearby(nearbyQuery.parse(request.query)));
  app.get('/stops/:id/arrivals', async (request) =>
    getArrivals(stopParams.parse(request.params).id),
  );
};
