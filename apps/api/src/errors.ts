import type { ErrorBody, ErrorCode } from '@devbus/shared';
import type { FastifyInstance } from 'fastify';
import type { z } from 'zod';

const STATUS: Record<ErrorCode, number> = {
  invalid_request: 400,
  wrong_code: 400,
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  rate_limited: 429,
  not_built: 501,
  unavailable: 503,
  internal: 500,
};

export class HttpError extends Error {
  readonly statusCode: number;

  constructor(
    readonly errorCode: ErrorCode,
    message: string,
  ) {
    super(message);
    this.statusCode = STATUS[errorCode];
  }
}

/** For endpoints that are agreed on but not built. */
export function notBuilt(): never {
  throw new HttpError('not_built', 'Not built yet');
}

/** Checks what a client sent. The message names each field that is wrong. */
export function parse<Schema extends z.ZodType>(schema: Schema, input: unknown): z.infer<Schema> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const problems = result.error.issues.map(({ path, message }) =>
    path.length > 0 ? `${path.join('.')}: ${message}` : message,
  );
  throw new HttpError('invalid_request', problems.join('; '));
}

const body = (code: ErrorCode, message: string): ErrorBody => ({ error: { code, message } });

/** Fastify and its plugins only give a status. */
function codeOf(status: number): ErrorCode {
  const known = Object.entries(STATUS).find(([, value]) => value === status);
  if (known) return known[0] as ErrorCode;
  return status >= 400 && status < 500 ? 'invalid_request' : 'internal';
}

export function handleErrors(app: FastifyInstance) {
  app.setErrorHandler((error, request, reply) => {
    const status = (error as { statusCode?: number }).statusCode ?? 500;
    const own = error instanceof HttpError;
    if (status >= 500 && !own) request.log.error(error);
    // The details of an unexpected failure stay in the log.
    const message = own || status < 500 ? (error as Error).message : 'Something went wrong';
    return reply.code(status).send(body(own ? error.errorCode : codeOf(status), message));
  });
}

/** Counted by the rate limit too, so call it after that plugin is there. */
export function handleNotFound(app: FastifyInstance) {
  app.setNotFoundHandler({ preHandler: app.rateLimit() }, (_request, reply) =>
    reply.code(404).send(body('not_found', 'There is nothing at this address')),
  );
}
