import { z } from 'zod';

// The lists are exported too: the database builds its enums from them.

export const USER_ROLES = ['rider', 'conductor', 'admin'] as const;
export const userRole = z.enum(USER_ROLES);
export type UserRole = z.infer<typeof userRole>;

/** How someone shares on a trip. */
export const RIDER_MODES = ['rider', 'conductor'] as const;
export const riderMode = z.enum(RIDER_MODES);
export type RiderMode = z.infer<typeof riderMode>;

/** Stored on a trip. */
export const TRIP_STATUSES = ['scheduled', 'live', 'completed', 'cancelled'] as const;
export const tripStatus = z.enum(TRIP_STATUSES);
export type TripStatus = z.infer<typeof tripStatus>;

export const REPORT_TYPES = ['crowded', 'breakdown', 'cancelled', 'wrong_bus'] as const;
export const reportType = z.enum(REPORT_TYPES);
export type ReportType = z.infer<typeof reportType>;
