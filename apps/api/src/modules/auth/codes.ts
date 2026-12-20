import { createHmac, randomInt } from 'node:crypto';

import type { Redis } from 'ioredis';

import { HttpError } from '../../errors';

/** SMS on a weak network can be slow. */
const VALID_S = 10 * 60;
const MAX_TRIES = 5;
const HOUR_S = 60 * 60;
const MAX_PER_HOUR = 5;

/**
 * Salted with a secret that is not in the database. A plain hash would not hide a phone number:
 * there are few enough of them to try them all.
 */
export const hashPhone = (phone: string, salt: string) =>
  createHmac('sha256', salt).update(phone).digest('hex');

/** The one-time codes. They live in Redis, hashed, and never hold the number. */
export function codeStore(redis: Redis, salt: string) {
  const hashCode = (phoneHash: string, code: string) =>
    createHmac('sha256', salt).update(`${phoneHash} ${code}`).digest('hex');
  const keys = (phoneHash: string) => ({
    code: `otp:${phoneHash}`,
    tries: `otp-tries:${phoneHash}`,
    sent: `otp-sent:${phoneHash}`,
  });

  return {
    /** A new code replaces the one before it. */
    async create(phoneHash: string) {
      const key = keys(phoneHash);
      const [sent] = await run(redis.multi().incr(key.sent).expire(key.sent, HOUR_S, 'NX'));
      if (Number(sent) > MAX_PER_HOUR) {
        throw new HttpError('rate_limited', 'Too many codes for this number. Try again in an hour');
      }
      const code = String(randomInt(1_000_000)).padStart(6, '0');
      await run(
        redis.multi().set(key.code, hashCode(phoneHash, code), 'EX', VALID_S).del(key.tries),
      );
      return code;
    },

    /** Works once for each code. Refuses even the right one after too many wrong ones. */
    async use(phoneHash: string, code: string) {
      const key = keys(phoneHash);
      const [tries, , saved] = await run(
        redis.multi().incr(key.tries).expire(key.tries, VALID_S).get(key.code),
      );
      if (Number(tries) > MAX_TRIES) {
        throw new HttpError('rate_limited', 'Too many wrong codes. Ask for a new one');
      }
      // Of two requests with the right code, only one deletes it.
      const right = saved === hashCode(phoneHash, code) && (await redis.del(key.code)) === 1;
      if (!right) throw new HttpError('wrong_code', 'The code is wrong or too old');
    },
  };
}

/** The answers of a transaction. Redis being down must refuse the request, not skip a limit. */
async function run(transaction: ReturnType<Redis['multi']>) {
  const answers = (await transaction.exec()) ?? [];
  return answers.map(([error, answer]) => {
    if (error) throw error;
    return answer;
  });
}
