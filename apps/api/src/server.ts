import { buildApp } from './app';
import { readEnv } from './env';
import { startRealtime } from './realtime';

const env = readEnv(process.env);
const app = await buildApp(env);
startRealtime(app, env.CORS_ORIGINS);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => app.close().then(() => process.exit(0)));
}

await app.listen({ port: env.PORT, host: '0.0.0.0' });
