import { riderMode } from '@devbus/shared';
import { z } from 'zod';

export const tripParams = z.object({ id: z.uuid() });

export const joinBody = z.object({ scheduledTripId: z.uuid(), mode: riderMode });
export type JoinBody = z.infer<typeof joinBody>;
