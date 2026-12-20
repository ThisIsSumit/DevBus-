import { z } from 'zod';

export const stopParams = z.object({ id: z.uuid() });

export const nearbyQuery = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
});
export type NearbyQuery = z.infer<typeof nearbyQuery>;
