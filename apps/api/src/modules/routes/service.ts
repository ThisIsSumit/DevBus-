import { notBuilt } from '../../errors';

/** All active routes. */
export async function listRoutes() {
  return notBuilt();
}

/** One route with its shape and stops. */
export async function getRoute(_routeId: string) {
  return notBuilt();
}

/** Live buses and ETAs on a route. */
export async function getLiveBuses(_routeId: string) {
  return notBuilt();
}
