import type { SendCodeBody, Session, VerifyCodeBody } from '@devbus/shared';

import { notBuilt } from '../../errors';

/** Texts a 6-digit code. Phase 4: the stored phone number must be hashed. */
export async function sendCode(_body: SendCodeBody): Promise<void> {
  return notBuilt();
}

export async function verifyCode(_body: VerifyCodeBody): Promise<Session> {
  return notBuilt();
}
