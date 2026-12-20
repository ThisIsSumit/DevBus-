import type { FastifyRequest } from 'fastify';
import type { LoggerOptions } from 'pino';

import type { Env } from './env';

const SECRETS = ['authorization', 'phone', 'accessToken', 'refreshToken'];

/** Easy to read during development, one line of JSON per message in production. */
export function loggerOptions({ NODE_ENV, LOG_LEVEL }: Env): LoggerOptions {
  return {
    level: LOG_LEVEL,
    redact: SECRETS.flatMap((name) => [name, `*.${name}`, `*.*.${name}`]),
    serializers: {
      // Without the query, which can hold where someone is. Bodies are never logged.
      req: ({ method, url, ip }: FastifyRequest) => ({ method, url: url.split('?')[0], ip }),
    },
    ...(NODE_ENV === 'development' && {
      transport: { target: 'pino-pretty', options: { ignore: 'pid,hostname' } },
    }),
  };
}
