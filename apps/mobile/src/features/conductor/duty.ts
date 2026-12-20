import { z } from 'zod';

/** Kept on the phone once the PIN has been accepted. The PIN itself is never saved. */
const duty = z.object({ routeId: z.string().min(1), onDuty: z.boolean() });
export type Duty = z.infer<typeof duty>;

/** Reads what was saved. Anything unexpected counts as not verified. */
export function parseDuty(saved: string | undefined): Duty | undefined {
  try {
    return duty.safeParse(JSON.parse(saved ?? 'null')).data;
  } catch {
    return undefined;
  }
}
