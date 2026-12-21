import { z } from 'zod';

import { heading, lat, lng } from './location';
import { direction } from './routes';

/** Socket.IO rooms a phone subscribes to. */
export const routeRoom = (routeId: string) => `route:${routeId}` as const;
export const stopRoom = (stopId: string) => `stop:${stopId}` as const;
export type Room = ReturnType<typeof routeRoom> | ReturnType<typeof stopRoom>;

export const room = z.string().regex(/^(route|stop):[\w-]{1,64}$/);

const tripId = z.string().min(1);

/** Below this a bus is drawn dashed and its ETA gets a "~". One rider alone stays below it. */
export const LOW_CONFIDENCE = 0.5;

export const busPosition = z.object({
  tripId,
  lat,
  lng,
  heading: heading.nullable(),
  /** Metres from the start of the route's shape, in both directions. */
  distanceAlong: z.number().nonnegative(),
  /** Metres per second. */
  speed: z.number().nonnegative(),
  /** Riders and conductors sharing this bus. */
  sharers: z.number().int().positive(),
  /** 0 to 1. */
  confidence: z.number().min(0).max(1),
  updatedAt: z.iso.datetime(),
});
export type BusPosition = z.infer<typeof busPosition>;

export const busEta = z.object({
  tripId,
  /** Predicted arrival time at each stop ahead, by stop id. */
  etas: z.record(z.string(), z.iso.datetime()),
});
export type BusEta = z.infer<typeof busEta>;

/** How full riders say the bus is, as in "How full is it?" on the report sheet. */
export const fullness = z.enum(['seatsFree', 'standing', 'packed']);
export type Fullness = z.infer<typeof fullness>;

export const tripStatusChange = z.object({
  tripId,
  /** So a phone that follows several routes knows which list a new bus is missing from. */
  routeId: z.string().min(1),
  status: z.enum(['live', 'delayed', 'completed', 'cancelled']),
});
export type TripStatusChange = z.infer<typeof tripStatusChange>;

/** One bus in the answer of GET /routes/{id}/live. The events above then keep it up to date. */
export const liveBus = z.object({
  routeId: z.string().min(1),
  scheduledTripId: z.string().min(1),
  direction,
  status: z.enum(['live', 'delayed']),
  /** null until a rider has told. */
  fullness: fullness.nullable(),
  position: busPosition,
  /** Stops ahead, as in bus.eta. */
  etas: busEta.shape.etas,
  /** When it was at each stop behind it, by stop id. */
  passedAt: z.record(z.string(), z.iso.datetime()),
});
export type LiveBus = z.infer<typeof liveBus>;

export const tripReport = z.object({
  tripId,
  type: z.enum(['crowded', 'breakdown']),
});
export type TripReport = z.infer<typeof tripReport>;

/** What the server sends, by event name. */
export const serverEvents = {
  'bus.position': busPosition,
  'bus.eta': busEta,
  'trip.status': tripStatusChange,
  'trip.report': tripReport,
} as const;

/** For typing a Socket.IO client or server. */
export type ServerToClientEvents = {
  [Name in keyof typeof serverEvents]: (payload: z.infer<(typeof serverEvents)[Name]>) => void;
};

export type ClientToServerEvents = {
  subscribe: (room: string) => void;
  unsubscribe: (room: string) => void;
};
