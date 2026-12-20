import { z } from 'zod';

/** An Indian mobile number: 10 digits, without +91. */
export const phone = z.string().regex(/^[6-9]\d{9}$/, 'Expected a 10-digit Indian mobile number');

/** Body of POST /auth/otp. */
export const sendCodeBody = z.object({ phone });
export type SendCodeBody = z.infer<typeof sendCodeBody>;

/** Body of POST /auth/verify. */
export const verifyCodeBody = z.object({ phone, code: z.string().regex(/^\d{6}$/) });
export type VerifyCodeBody = z.infer<typeof verifyCodeBody>;

/** Body of POST /auth/refresh. */
export const refreshBody = z.object({ refreshToken: z.string().min(1) });
export type RefreshBody = z.infer<typeof refreshBody>;

/** Answer of POST /auth/verify and POST /auth/refresh. */
export const session = z.object({
  /** A JWT, good for 15 minutes. */
  accessToken: z.string().min(1),
  /** Gets the next session, once: each answer brings a new one. */
  refreshToken: z.string().min(1),
});
export type Session = z.infer<typeof session>;
