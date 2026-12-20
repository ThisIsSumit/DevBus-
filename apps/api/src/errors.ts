import type { FastifyInstance } from 'fastify';
import { ZodError } from 'zod';

export class HttpError extends Error {
  constructor(
    readonly statusCode: number,
    message: string,
  ) {
    super(message);
  }
}

/** For endpoints that are agreed on but not built. */
export function notBuilt(): never {
  throw new HttpError(501, 'Not built yet');
}

export function handleErrors(app: FastifyInstance) {
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ZodError) {
      const issues = error.issues.map(({ path, message }) => ({ path: path.join('.'), message }));
      return reply.code(400).send({ error: 'Invalid request', issues });
    }
    const status = (error as { statusCode?: number }).statusCode ?? 500;
    if (status >= 500 && status !== 501) request.log.error(error);
    const message = status === 500 ? 'Something went wrong' : (error as Error).message;
    return reply.code(status).send({ error: message });
  });
}
