import { dayOfWeek, direction } from '@devbus/shared';
import { z } from 'zod';

/** GeoJSON has longitude first. A recorded trip may add the height, which is left out. */
const coordinates = z
  .array(z.number())
  .min(2)
  .transform(([lng = NaN, lat = NaN]) => ({ lng, lat }))
  .pipe(z.object({ lng: z.number().min(-180).max(180), lat: z.number().min(-90).max(90) }));

const line = z.object({
  geometry: z.object({ type: z.literal('LineString'), coordinates: z.array(coordinates).min(2) }),
});
const stop = z
  .object({
    geometry: z.object({ type: z.literal('Point'), coordinates }),
    properties: z.object({
      /** Keep it when a stop is moved or renamed: it stays the same stop in the database. */
      id: z.string().min(1),
      nameEn: z.string().min(1),
      nameHi: z.string().min(1),
    }),
  })
  .transform(({ geometry, properties }) => ({ ...properties, location: geometry.coordinates }));

/** One LineString, from the start town to the end town, and a Point for each stop. */
export const roadFile = z
  .object({
    type: z.literal('FeatureCollection'),
    features: z.array(
      z.looseObject({ geometry: z.looseObject({ type: z.enum(['LineString', 'Point']) }) }),
    ),
  })
  .transform(({ features }) => ({
    lines: features.filter(({ geometry }) => geometry.type === 'LineString'),
    stops: features.filter(({ geometry }) => geometry.type === 'Point'),
  }))
  .pipe(
    z.object({
      lines: z.array(line).length(1, 'The file needs exactly one LineString'),
      stops: z
        .array(stop)
        .min(2)
        .refine((stops) => new Set(stops.map(({ id }) => id)).size === stops.length, {
          error: 'Two stops have the same id',
        }),
    }),
  )
  .transform(({ lines, stops }) => ({
    shape: lines.flatMap(({ geometry }) => geometry.coordinates),
    stops,
  }));
export type Road = z.infer<typeof roadFile>;

const town = z.object({
  code: z.string().regex(/^[A-Z]{3}$/),
  en: z.string().min(1),
  hi: z.string().min(1),
});

export const timetableFile = z.object({
  /** The towns at the first and last point of the road. */
  start: town,
  end: town,
  note: z.string().nullable(),
  departures: z.array(
    z.object({
      direction,
      daysOfWeek: z.array(dayOfWeek).min(1),
      /** India time, from the first stop in this direction. */
      times: z.array(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)).min(1),
    }),
  ),
});
export type Timetable = z.infer<typeof timetableFile>;
