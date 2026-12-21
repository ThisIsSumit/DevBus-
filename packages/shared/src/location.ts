import { z } from 'zod';

/** The phone drops points that are less accurate than this. */
export const MAX_ACCURACY_M = 50;
export const MAX_POINTS_PER_BATCH = 20;

export const lat = z.number().min(-90).max(90);
export const lng = z.number().min(-180).max(180);
export const heading = z.number().min(0).max(360);

export const locationPoint = z.object({
  recordedAt: z.iso.datetime(),
  lat,
  lng,
  accuracyM: z.number().positive().max(MAX_ACCURACY_M),
  /** Metres per second. Null when the phone cannot tell. */
  speed: z.number().nonnegative().nullable(),
  heading: heading.nullable(),
  /** 0 to 1. Null when the phone cannot tell. */
  battery: z.number().min(0).max(1).nullable(),
  /** Android says a mock-location app made it. Such a point counts as untrusted. */
  mocked: z.boolean().default(false),
});
export type LocationPoint = z.infer<typeof locationPoint>;

/** Body of POST /trips/{id}/points. */
export const locationBatch = z.object({
  points: z.array(locationPoint).min(1).max(MAX_POINTS_PER_BATCH),
});
export type LocationBatch = z.infer<typeof locationBatch>;

/** The Redis Stream between the API and the location worker. */
export const POINTS_STREAM = 'points';

/** One entry of that stream, as JSON in its field `point`. */
export const streamPoint = locationPoint.extend({ tripId: z.uuid(), userId: z.uuid() });
export type StreamPoint = z.infer<typeof streamPoint>;
