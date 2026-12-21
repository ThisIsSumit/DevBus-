import { z } from 'zod';

import { RIDER_FLAG_REASONS } from './enums';
import { TRUSTED } from './events';

/** The trust score of a new account. Exactly TRUSTED: nobody has a reason to doubt them yet. */
export const FIRST_TRUST = TRUSTED;
/** Verifying with a depot PIN raises a conductor's trust to at least this. */
export const CONDUCTOR_TRUST = 0.8;
/** A trip on which the rider agreed with the others for at least AGREED_FOR_MS. */
export const TRUST_AGREED = 0.05;
export const AGREED_FOR_MS = 5 * 60_000;
/** Flagged as not on the bus. */
export const TRUST_OFF_BUS = -0.1;
/** Sent points from a mock-location app. */
export const TRUST_MOCKED = -0.3;

/** A rider further than this from where the others put the bus... */
export const OFF_BUS_M = 300;
/** ...for longer than this is asked "Are you on this bus?". */
export const OFF_BUS_FOR_MS = 60_000;

/**
 * Redis pub/sub channel on which the location worker names riders it flagged as not on their bus,
 * as JSON (offBusFlag). The alerts worker asks them by push.
 */
export const OFF_BUS_CHANNEL = 'riders:offBus';
export const offBusFlag = z.object({ tripId: z.uuid(), userId: z.uuid() });
export type OffBusFlag = z.infer<typeof offBusFlag>;

/** Body of POST /trips/{id}/on-bus: the answer to "Are you on this bus?". */
export const onBusAnswer = z.strictObject({ onBus: z.boolean() });
export type OnBusAnswer = z.infer<typeof onBusAnswer>;

export const riderFlagReason = z.enum(RIDER_FLAG_REASONS);
export type RiderFlagReason = z.infer<typeof riderFlagReason>;

/** Answer of GET /admin/flags. Newest first; at most 100 of each. */
export const adminFlags = z.object({
  trips: z.array(
    z.object({
      tripId: z.uuid(),
      routeCode: z.string(),
      direction: z.enum(['outbound', 'inbound']),
      serviceDate: z.iso.date(),
      /** "08:30" */
      departTime: z.string(),
      status: z.string(),
      /** Riders of the trip that were flagged, and how many flags each reason gave. */
      flaggedRiders: z.number().int().nonnegative(),
      mockLocation: z.number().int().nonnegative(),
      offBus: z.number().int().nonnegative(),
      lastFlagAt: z.iso.datetime(),
    }),
  ),
  users: z.array(
    z.object({
      userId: z.uuid(),
      name: z.string().nullable(),
      role: z.enum(['rider', 'conductor', 'admin']),
      trustScore: z.number(),
      mockLocation: z.number().int().nonnegative(),
      offBus: z.number().int().nonnegative(),
      /** Of their off-bus flags: answered "yes, I am on it", "no", or not at all. */
      saidOnBus: z.number().int().nonnegative(),
      saidNotOnBus: z.number().int().nonnegative(),
      lastFlagAt: z.iso.datetime(),
    }),
  ),
});
export type AdminFlags = z.infer<typeof adminFlags>;
