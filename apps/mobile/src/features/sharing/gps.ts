import { isLowPowerModeEnabledAsync } from 'expo-battery';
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

import { colors } from '../../theme/tokens';
import { fixEveryMs, useBatterySaver } from '../settings/batterySaver';

import type { Fix } from './fixes';

export const GPS_TASK = 'share-bus-location';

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

/** What the notification of the running GPS says. */
export type GpsNotice = { title: string; body: string };

/**
 * Fixes go to the task in task.ts, also with the screen off: the notification makes it a foreground
 * service, so "while using the app" is enough permission. Only works while the app is open. Asked
 * again while it runs, it only changes the notification.
 */
export async function startGps(notice: GpsNotice) {
  const phoneSaving = await isLowPowerModeEnabledAsync().catch(() => false);
  await startLocationUpdatesAsync(GPS_TASK, {
    accuracy: Accuracy.High,
    timeInterval: fixEveryMs(useBatterySaver.getState().on, phoneSaving),
    // Android would wait for both the time and the distance. The rule of 50 m is in fixes.ts.
    distanceInterval: 0,
    foregroundService: {
      notificationTitle: notice.title,
      notificationBody: notice.body,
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

export const toFix = ({ timestamp, coords, mocked }: LocationObject): Fix => ({
  at: Math.round(timestamp),
  lat: coords.latitude,
  lng: coords.longitude,
  accuracy: known(coords.accuracy),
  speed: known(coords.speed),
  heading: known(coords.heading),
  mocked: mocked === true,
});
