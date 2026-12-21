import { z } from 'zod';

import { heading, lat, lng } from './location';
import { direction } from './routes';

/** Socket.IO rooms a phone subscribes to. */
export const routeRoom = (routeId: string) => `route:${routeId}` as const;
export const stopRoom = (stopId: string) => `stop:${stopId}` as const;
export type Room = ReturnType<typeof routeRoom> | ReturnType<typeof stopRoom>;

export const room = z.string().regex(/^(route|stop):[\w-]{1,64}$/);

const tripId = z.string().min(1);

/**
 * How far an ETA can be trusted. high: two or more trusted riders share the bus. low: one rider, or
 * riders with little trust; the bus is drawn dashed and its ETA gets a "~". scheduled: nobody shares
 * it, so the time is the timetable's with the usual delay.
 */
export const ETA_CONFIDENCES = ['high', 'low', 'scheduled'] as const;
export const etaConfidence = z.enum(ETA_CONFIDENCES);
export type EtaConfidence = z.infer<typeof etaConfidence>;

/** A rider with at least this trust score counts as trusted. Every new rider starts there. */
export const TRUSTED = 0.5;
/** Trusted riders a bus needs for high confidence. */
export const TRUSTED_FOR_HIGH = 2;

/** A bus is late from this many seconds behind the timetable. */
export const LATE_S = 5 * 60;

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
  /** Those of them with a trust score of at least TRUSTED. */
  trusted: z.number().int().nonnegative(),
  /** 0 to 1: how sure the merge is of the place. */
  confidence: z.number().min(0).max(1),
  updatedAt: z.iso.datetime(),
});
export type BusPosition = z.infer<typeof busPosition>;

/** The confidence of a live bus's ETAs. */
export const confidenceOf = ({ trusted }: Pick<BusPosition, 'trusted'>): 'high' | 'low' =>
  trusted >= TRUSTED_FOR_HIGH ? 'high' : 'low';

export const busEta = z.object({
  tripId,
  /** Predicted arrival time at each stop ahead, by stop id. */
  etas: z.record(z.string(), z.iso.datetime()),
  /** Seconds behind the timetable at the next stop; below 0 when early. Null past the last stop. */
  delayS: z.number().int().nullable(),
});
export type BusEta = z.infer<typeof busEta>;

/**
 * A bus.eta as the alerts worker hears it, on ETA_CHANNEL: with the route, which phones know, and
 * the trusted riders, which give the confidence its notifications tell.
 */
export const busEtaUpdate = busEta.extend({
  routeId: z.string().min(1),
  trusted: z.number().int().min(0),
});
export type BusEtaUpdate = z.infer<typeof busEtaUpdate>;

/** How full riders say the bus is, as in "How full is it?" on the report sheet. */
export const FULLNESS = ['seatsFree', 'standing', 'packed'] as const;
export const fullness = z.enum(FULLNESS);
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
  /** How full riders said it is, in the last 45 minutes. null until someone has told. */
  fullness: fullness.nullable(),
  /** A rider has said it broke down, in the last hour. */
  breakdown: z.boolean().default(false),
  position: busPosition,
  /** Stops ahead, as in bus.eta. */
  etas: busEta.shape.etas,
  delayS: busEta.shape.delayS,
  /** When it was at each stop behind it, by stop id. */
  passedAt: z.record(z.string(), z.iso.datetime()),
});
export type LiveBus = z.infer<typeof liveBus>;

/** A departure of the timetable that nobody shares, in the answer of GET /routes/{id}/live. */
export const scheduledRun = z.object({
  source: z.literal('scheduled'),
  confidence: z.literal('scheduled'),
  scheduledTripId: z.string().min(1),
  routeId: z.string().min(1),
  direction,
  /** "2026-12-21": the day the timetable runs it. */
  serviceDate: z.iso.date(),
  /** When it leaves its first stop: the timetable's time with the usual delay. */
  departsAt: z.iso.datetime(),
  /** The usual delay of this departure in seconds, over the last 4 weeks. Null until it is known. */
  delayS: z.number().int().nullable(),
  /** Every stop in this direction, by stop id, with the usual delay. */
  etas: busEta.shape.etas,
});
export type ScheduledRun = z.infer<typeof scheduledRun>;

/** Answer of GET /routes/{id}/live: live buses and the timetable's runs, in the order they leave. */
export const routeLive = z.object({
  trips: z.array(
    z.discriminatedUnion('source', [
      liveBus.extend({
        source: z.literal('live'),
        confidence: etaConfidence.exclude(['scheduled']),
      }),
      scheduledRun,
    ]),
  ),
});
export type RouteLive = z.infer<typeof routeLive>;

/** A rider told how full a bus is, or that it broke down. Cancelled buses come as trip.status. */
export const tripReport = z.object({
  tripId,
  type: z.enum(['crowded', 'breakdown']),
  /** Only for crowded. */
  fullness: fullness.nullable(),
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
