import type { Session } from '@devbus/shared';

/** What the app needs from sign-in. Phone numbers are 10 digits, without +91. */
export interface AuthService {
  /** POST /auth/otp. Call again to resend. */
  sendCode(phone: string): Promise<void>;
  /** POST /auth/verify. Rejects with AuthError 'wrongCode' when the code does not match. */
  verifyCode(phone: string, code: string): Promise<Session>;
}

export type AuthErrorReason = 'wrongCode' | 'tooManyTries';

/** The errors the screens explain in detail; anything else reads as a failed connection. */
export class AuthError extends Error {
  readonly reason: AuthErrorReason;

  constructor(reason: AuthErrorReason) {
    super(reason);
    this.name = 'AuthError';
    this.reason = reason;
  }
}
