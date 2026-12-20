import { z } from 'zod';

/** An Indian mobile number: 10 digits, without +91. */
export const phone = z.string().regex(/^[6-9]\d{9}$/);

/** Body of POST /auth/otp. */
export const sendCodeBody = z.object({ phone });
export type SendCodeBody = z.infer<typeof sendCodeBody>;

/** Body of POST /auth/verify. */
export const verifyCodeBody = z.object({ phone, code: z.string().regex(/^\d{6}$/) });
export type VerifyCodeBody = z.infer<typeof verifyCodeBody>;

export const session = z.object({
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
});
export type Session = z.infer<typeof session>;
