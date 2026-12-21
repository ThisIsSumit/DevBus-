import jwt from '@fastify/jwt';
import type { UserRole } from '@devbus/shared';
import type { FastifyRequest } from 'fastify';
import fp from 'fastify-plugin';

import { HttpError } from '../errors';

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: { sub: string; role: UserRole };
    user: { sub: string; role: UserRole };
  }
}

export const authPlugin = fp<{ secret: string }>(async (app, { secret }) => {
  await app.register(jwt, { secret, sign: { expiresIn: '15m' } });
});

/** Use as onRequest on routes that need a signed-in user. Answers 401 otherwise. */
export async function signedIn(request: FastifyRequest) {
  await request.jwtVerify();
}

/** Use as onRequest on routes for admins alone. Answers 401 or 403 otherwise. */
export async function adminOnly(request: FastifyRequest) {
  await signedIn(request);
  if (request.user.role !== 'admin') throw new HttpError('forbidden', 'Only admins can do this');
}
