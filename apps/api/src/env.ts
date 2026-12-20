import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'silent']).default('info'),
  PORT: z.coerce.number().int().min(0).max(65_535).default(3000),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  REDIS_URL: z.url({ protocol: /^rediss?$/ }),
  JWT_SECRET: z.string().min(32),
  /** Mixed into the hash of every phone number. With another one, nobody finds their account again. */
  PHONE_SALT: z.string().min(32),
  /** "console" only writes the codes in the log, so production has to ask for it by name. */
  SMS_PROVIDER: z.enum(['console']),
  /** Websites that may call the API, separated by commas. The mobile app needs none. */
  CORS_ORIGINS: z
    .string()
    .default('')
    .transform((list) => list.split(',').map((origin) => origin.trim()))
    .transform((list) => list.filter(Boolean))
    .pipe(z.array(z.url({ protocol: /^https?$/ }))),
  /** Proxies in front of the server. With a wrong number, rate limits count the wrong address. */
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
});

export type Env = z.infer<typeof schema>;

/** Stops the server at start-up, naming the variable, when something is missing. */
export function readEnv(source: NodeJS.ProcessEnv): Env {
  const sms = source.NODE_ENV === 'production' ? undefined : 'console';
  const result = schema.safeParse({ SMS_PROVIDER: sms, ...source });
  if (!result.success) throw new Error(`Bad environment:\n${z.prettifyError(result.error)}`);
  return result.data;
}
