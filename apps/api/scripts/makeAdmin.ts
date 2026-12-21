import { createDb, schema } from '@devbus/db';
import { phone } from '@devbus/shared';
import { eq } from 'drizzle-orm';
import { z } from 'zod';

import { hashPhone } from '../src/modules/auth/codes';

/*
 * Makes the account of a phone number an admin, who may create conductor PINs. The number must have
 * signed in once. Its next access token, within 15 minutes, says "admin".
 *   pnpm --filter @devbus/api make-admin 9876543210
 */
const url = z.url('Set DATABASE_URL in apps/api/.env').parse(process.env.DATABASE_URL);
const salt = z.string().min(32, 'Set PHONE_SALT in apps/api/.env').parse(process.env.PHONE_SALT);
const number = phone.parse(process.argv[2]);

const { db, close } = createDb(url);
try {
  const made = await db
    .update(schema.users)
    .set({ role: 'admin' })
    .where(eq(schema.users.phoneHash, hashPhone(number, salt)))
    .returning({ id: schema.users.id });
  console.log(made.length > 0 ? 'Done: that account is an admin.' : 'No account has that number.');
} finally {
  await close();
}
