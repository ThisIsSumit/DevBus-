import { z } from 'zod';

const schema = z.object({
  PORT: z.coerce.number().int().default(3000),
  DATABASE_URL: z.url(),
  REDIS_URL: z.url(),
  JWT_SECRET: z.string().min(32),
});

export type Env = z.infer<typeof schema>;

/** Stops the server at start-up, naming the variable, when something is missing. */
export function readEnv(source: NodeJS.ProcessEnv): Env {
  const result = schema.safeParse(source);
  if (!result.success) throw new Error(`Bad environment:\n${z.prettifyError(result.error)}`);
  return result.data;
}
