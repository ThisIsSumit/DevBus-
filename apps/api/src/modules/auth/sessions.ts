import { createHash, randomBytes, randomUUID } from 'node:crypto';

import { schema, type Db } from '@devbus/db';
import { and, eq, lt } from 'drizzle-orm';
import { z } from 'zod';

import { HttpError } from '../../errors';

const { sessions, users } = schema;

/** Counted again from every refresh, so only a phone that stays away this long signs in again. */
const KEPT_MS = 60 * 24 * 60 * 60_000;

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
const expiry = () => new Date(Date.now() + KEPT_MS);
/** The session's id comes first, to recognise an old token of a session that still runs. */
const newToken = (id: string) => `${id}.${randomBytes(32).toString('base64url')}`;

/** Signs a phone in. Other phones of the same person stay signed in. */
export async function startSession(db: Db, userId: string) {
  await db
    .delete(sessions)
    .where(and(eq(sessions.userId, userId), lt(sessions.expiresAt, new Date())));
  const id = randomUUID();
  const token = newToken(id);
  await db
    .insert(sessions)
    .values({ id, userId, tokenHash: hashToken(token), expiresAt: expiry() });
  return token;
}

/**
 * Trades a refresh token for the next one. The token before the current one is still accepted,
 * because on a weak network the answer with the newer one can get lost. Anything older has been
 * copied, so the whole session ends.
 */
export async function renewSession(db: Db, token: string) {
  const id = z.uuid().safeParse(token.split('.')[0]).data;
  const renewed =
    id &&
    (await db.transaction(async (tx) => {
      const [found] = await tx
        .select({ session: sessions, role: users.role })
        .from(sessions)
        .innerJoin(users, eq(users.id, sessions.userId))
        .where(eq(sessions.id, id))
        .for('update', { of: sessions });
      if (!found) return undefined;

      const { session, role } = found;
      const hash = hashToken(token);
      const known = hash === session.tokenHash || hash === session.previousHash;
      if (!known || session.expiresAt < new Date()) {
        await tx.delete(sessions).where(eq(sessions.id, session.id));
        return undefined;
      }
      const next = newToken(session.id);
      await tx
        .update(sessions)
        .set({ tokenHash: hashToken(next), previousHash: hash, expiresAt: expiry() })
        .where(eq(sessions.id, session.id));
      return { token: next, userId: session.userId, role };
    }));
  // Outside the transaction, which an error would undo.
  if (!renewed) throw new HttpError('unauthorized', 'Sign in again');
  return renewed;
}
