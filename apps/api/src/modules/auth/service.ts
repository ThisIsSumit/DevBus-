import { schema } from '@devbus/db';
import type { SendCodeBody, Session, UserRole, VerifyCodeBody } from '@devbus/shared';
import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';

import { HttpError } from '../../errors';
import type { SmsProvider } from '../../sms';

import { codeStore, hashPhone } from './codes';
import { renewSession, startSession } from './sessions';

const { locationPoints, users } = schema;

type Options = { phoneSalt: string; sms: SmsProvider };

export function authService(app: FastifyInstance, { phoneSalt, sms }: Options) {
  const { db, jwt, log, redis } = app;
  const codes = codeStore(redis, phoneSalt);

  const sessionOf = (userId: string, role: UserRole, refreshToken: string): Session => ({
    accessToken: jwt.sign({ sub: userId, role }),
    refreshToken,
  });

  return {
    /** Texts a 6-digit code. */
    async sendCode({ phone }: SendCodeBody) {
      const code = await codes.create(hashPhone(phone, phoneSalt));
      try {
        await sms.sendCode(phone, code);
      } catch (error) {
        log.error(error, 'SMS');
        throw new HttpError('unavailable', 'The code could not be sent');
      }
    },

    /** Signs in, or signs up whoever uses this number for the first time. */
    async verifyCode({ phone, code }: VerifyCodeBody): Promise<Session> {
      const phoneHash = hashPhone(phone, phoneSalt);
      await codes.use(phoneHash, code);
      const [user] = await db
        .insert(users)
        .values({ phoneHash })
        // Changes nothing, but makes the row that is already there come back.
        .onConflictDoUpdate({ target: users.phoneHash, set: { phoneHash } })
        .returning({ id: users.id, role: users.role });
      if (!user) throw new Error('The user was not saved');
      return sessionOf(user.id, user.role, await startSession(db, user.id));
    },

    async refresh(refreshToken: string): Promise<Session> {
      const { userId, role, token } = await renewSession(db, refreshToken);
      return sessionOf(userId, role, token);
    },

    /** Everything that belongs to the user: sessions, trips, alerts and reports go along. */
    async deleteAccount(userId: string) {
      await db.transaction(async (tx) => {
        // No foreign key, so these do not.
        await tx.delete(locationPoints).where(eq(locationPoints.userId, userId));
        await tx.delete(users).where(eq(users.id, userId));
      });
    },
  };
}
