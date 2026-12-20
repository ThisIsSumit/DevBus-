import type { FastifyBaseLogger } from 'fastify';

import type { Env } from '../env';

/** Sends the sign-in codes. One object for each company we could send them with. */
export interface SmsProvider {
  /** Rejects when the message was not accepted. `phone` is 10 digits, without +91. */
  sendCode(phone: string, code: string): Promise<void>;
}

/** Add the real provider here and to SMS_PROVIDER in env.ts. */
export function createSmsProvider({ SMS_PROVIDER }: Env, log: FastifyBaseLogger): SmsProvider {
  switch (SMS_PROVIDER) {
    case 'console':
      return consoleProvider(log);
  }
}

/** Development only: sends nothing, and writes the code in the server's log. */
const consoleProvider = (log: FastifyBaseLogger): SmsProvider => ({
  async sendCode(phone, code) {
    log.info(`Sign-in code for the number ending in ${phone.slice(-2)}: ${code}`);
  },
});
