// zod re-exports all of its 40-odd languages as `z.locales`, and Metro keeps whatever is exported.
// DevBus shows its own messages and never uses them, so only English, zod's default, is kept.
export { default as en } from 'zod/v4/locales/en.js';
