import { z } from 'zod';

export const routeParams = z.object({ id: z.uuid() });
