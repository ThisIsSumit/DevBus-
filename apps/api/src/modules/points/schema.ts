import { z } from 'zod';

export { locationBatch } from '@devbus/shared';

export const pointParams = z.object({ id: z.uuid() });
