import { schema, type Db } from '@devbus/db';
import { asc, eq } from 'drizzle-orm';

import { HttpError } from '../../errors';

const {
  conductors,
  devices,
  locationPoints,
  reports,
  riderFlags,
  sessions,
  stopAlerts,
  tripRiders,
  tripViews,
  users,
} = schema;

/**
 * Everything the server keeps about one rider, for them to download. Push tokens and session hashes
 * are left out: they open nothing for the rider and would only help someone who took the file.
 */
export async function exportData(db: Db, userId: string) {
  const [account] = await db
    .select({
      id: users.id,
      name: users.name,
      role: users.role,
      language: users.lang,
      trustScore: users.trustScore,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.id, userId));
  if (!account) throw new HttpError('not_found', 'No such account');

  const [phones, signIns, rides, busesWatched, alerts, sentReports, flags, conductor, points] =
    await Promise.all([
      db
        .select({
          platform: devices.platform,
          language: devices.lang,
          updatedAt: devices.updatedAt,
        })
        .from(devices)
        .where(eq(devices.userId, userId)),
      db
        .select({ startedAt: sessions.createdAt, expiresAt: sessions.expiresAt })
        .from(sessions)
        .where(eq(sessions.userId, userId))
        .orderBy(asc(sessions.createdAt)),
      db
        .select({
          tripId: tripRiders.tripId,
          mode: tripRiders.mode,
          joinedAt: tripRiders.joinedAt,
          leftAt: tripRiders.leftAt,
          trustScore: tripRiders.trustScore,
          peopleHelped: tripRiders.peopleHelped,
        })
        .from(tripRiders)
        .where(eq(tripRiders.userId, userId))
        .orderBy(asc(tripRiders.joinedAt)),
      db
        .select({ tripId: tripViews.tripId, viewedAt: tripViews.viewedAt })
        .from(tripViews)
        .where(eq(tripViews.userId, userId))
        .orderBy(asc(tripViews.viewedAt)),
      db
        .select({
          id: stopAlerts.id,
          tripId: stopAlerts.tripId,
          scheduledTripId: stopAlerts.scheduledTripId,
          stopId: stopAlerts.stopId,
          minutesBefore: stopAlerts.minutesBefore,
          tellIfLate: stopAlerts.tellIfLate,
          daysOfWeek: stopAlerts.daysOfWeek,
          label: stopAlerts.label,
          enabled: stopAlerts.enabled,
          firedAt: stopAlerts.firedAt,
          snoozedUntil: stopAlerts.snoozedUntil,
          createdAt: stopAlerts.createdAt,
        })
        .from(stopAlerts)
        .where(eq(stopAlerts.userId, userId))
        .orderBy(asc(stopAlerts.createdAt)),
      db
        .select({
          tripId: reports.tripId,
          type: reports.type,
          fullness: reports.fullness,
          createdAt: reports.createdAt,
        })
        .from(reports)
        .where(eq(reports.userId, userId))
        .orderBy(asc(reports.createdAt)),
      db
        .select({
          tripId: riderFlags.tripId,
          reason: riderFlags.reason,
          createdAt: riderFlags.createdAt,
          saidOnBus: riderFlags.saidOnBus,
          answeredAt: riderFlags.answeredAt,
        })
        .from(riderFlags)
        .where(eq(riderFlags.userId, userId))
        .orderBy(asc(riderFlags.createdAt)),
      db
        .select({ routeId: conductors.routeId, verifiedAt: conductors.verifiedAt })
        .from(conductors)
        .where(eq(conductors.userId, userId)),
      db
        .select({
          tripId: locationPoints.tripId,
          recordedAt: locationPoints.recordedAt,
          location: locationPoints.location,
          accuracyM: locationPoints.accuracyM,
          speed: locationPoints.speed,
          heading: locationPoints.heading,
        })
        .from(locationPoints)
        .where(eq(locationPoints.userId, userId))
        .orderBy(asc(locationPoints.recordedAt)),
    ]);

  return {
    exportedAt: new Date().toISOString(),
    about:
      'Everything DevBus keeps about your account. Your phone number is not stored: only a salted hash of it, which cannot be turned back into the number.',
    account,
    phones,
    signIns,
    rides,
    busesWatched,
    alerts,
    reports: sentReports,
    flags,
    conductor: conductor[0] ?? null,
    locationPoints: points.map(({ location, ...point }) => ({ ...point, ...location })),
  };
}
