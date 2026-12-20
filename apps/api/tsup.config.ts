import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/server.ts', 'src/migrate.ts'],
  format: 'esm',
  target: 'node22',
  clean: true,
  // These packages ship TypeScript, so they go into the bundle.
  noExternal: [/^@devbus\//],
});
