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
