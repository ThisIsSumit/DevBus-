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

/** Why a trip is completed. After silence the bus may still be driving, so it can go live again. */
export const TRIP_END_REASONS = ['last_stop', 'silence'] as const;

/** Why the location worker doubted a rider. */
export const RIDER_FLAG_REASONS = ['mock_location', 'off_bus'] as const;

export const REPORT_TYPES = ['crowded', 'breakdown', 'cancelled', 'wrong_bus'] as const;
export const reportType = z.enum(REPORT_TYPES);
export type ReportType = z.infer<typeof reportType>;

/** The languages of the app, and of the push notifications it gets. */
export const LANGUAGES = ['en', 'hi'] as const;
export const language = z.enum(LANGUAGES);
export type Language = z.infer<typeof language>;

export const PLATFORMS = ['android', 'ios'] as const;
export const platform = z.enum(PLATFORMS);
export type Platform = z.infer<typeof platform>;
