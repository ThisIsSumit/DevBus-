import {
  Accuracy,
  enableNetworkProviderAsync,
  hasServicesEnabledAsync,
  hasStartedLocationUpdatesAsync,
  requestForegroundPermissionsAsync,
  startLocationUpdatesAsync,
  stopLocationUpdatesAsync,
  type LocationObject,
} from 'expo-location';

import { i18n } from '../../i18n';
import { colors } from '../../theme/tokens';

import type { Fix } from './fixes';

export const GPS_TASK = 'share-bus-location';

const FIX_EVERY_MS = 20_000;

export type GpsProblem = 'notAllowed' | 'notPrecise' | 'gpsOff';

/** What keeps the phone from telling where the bus is, after asking the rider to allow it. */
export async function findGpsProblem(): Promise<GpsProblem | undefined> {
  const { granted, android } = await requestForegroundPermissionsAsync();
  if (!granted) return 'notAllowed';
  // An approximate place can be a few kilometres off.
  if (android?.accuracy === 'coarse') return 'notPrecise';
  if (await hasServicesEnabledAsync()) return undefined;
  // Android's own question, which turns location on without leaving the app.
  await enableNetworkProviderAsync().catch(() => undefined);
  return (await hasServicesEnabledAsync()) ? undefined : 'gpsOff';
}

/**
 * Fixes go to the task in task.ts, also with the screen off: the notification makes it a foreground
 * service, so "while using the app" is enough permission. Only works while the app is open.
 */
export async function startGps(stopName: string) {
  await startLocationUpdatesAsync(GPS_TASK, {
    accuracy: Accuracy.High,
    timeInterval: FIX_EVERY_MS,
    // Android would wait for both the time and the distance. The rule of 50 m is in fixes.ts.
    distanceInterval: 0,
    foregroundService: {
      notificationTitle: i18n.t('share.notification'),
      notificationBody: i18n.t('share.notificationDetail', { stop: stopName }),
      notificationColor: colors.pine,
    },
  });
}

export async function stopGps() {
  if (await isGpsOn()) await stopLocationUpdatesAsync(GPS_TASK);
}

export const isGpsOn = () => hasStartedLocationUpdatesAsync(GPS_TASK);

/** A negative number means the phone does not know. */
const known = (value: number | null) => (value === null || value < 0 ? null : value);

export const toFix = ({ timestamp, coords }: LocationObject): Fix => ({
  at: Math.round(timestamp),
  lat: coords.latitude,
  lng: coords.longitude,
  accuracy: known(coords.accuracy),
  speed: known(coords.speed),
  heading: known(coords.heading),
});
