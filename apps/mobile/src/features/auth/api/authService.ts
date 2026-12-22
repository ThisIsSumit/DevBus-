import { session, type SendCodeBody, type VerifyCodeBody } from '@devbus/shared';
import { z } from 'zod';

import { api, ApiError } from '../../../lib/api';
import { saveSession } from '../../../lib/session';

import { AuthError } from './authError';

export { AuthError, type AuthErrorReason } from './authError';

/** Phone numbers are 10 digits, without +91. */
export const authService = {
  /** Call again to resend. */
  async sendCode(phone: string) {
    const body: SendCodeBody = { phone };
    await api('/v1/auth/otp', z.void(), { body }).catch(explain);
  },

  /** Signs in and keeps the session on the phone. */
  async verifyCode(phone: string, code: string) {
    const body: VerifyCodeBody = { phone, code };
    await saveSession(await api('/v1/auth/verify', session, { body }).catch(explain));
  },
};

function explain(error: unknown): never {
  if (error instanceof ApiError) {
    if (error.code === 'wrong_code') throw new AuthError('wrongCode');
    if (error.code === 'rate_limited') throw new AuthError('tooManyTries');
  }
  throw error;
}
