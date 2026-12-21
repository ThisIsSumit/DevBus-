import type { Language, PushData } from '@devbus/shared';
import Constants from 'expo-constants';
import { getExpoPushTokenAsync, getPermissionsAsync } from 'expo-notifications';
import { Platform } from 'react-native';
import { create } from 'zustand';

import { storage } from '@/lib/mmkv';

import { alertsService } from './api';
import { getCurrentArrival, showArrival } from './arrival';
import { changeTripAlert, findTripAlert } from './tripAlerts';

const KEY = 'pushReady';

/**
 * The server can reach this phone, so it tells alerts saved there and the phone's own alarms for
 * them stand aside. Kept, so a phone that starts without a network does not ring twice.
 */
export const usePushReady = create<{ ready: boolean }>(() => ({
  ready: storage.getBoolean(KEY) ?? false,
}));
usePushReady.subscribe(({ ready }) => storage.set(KEY, ready));

/** Set in app.config.ts from EAS_PROJECT_ID. Without it there are no push tokens. */
const projectId = (): string | undefined =>
  Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId;

/** What this run of the app has told the server, so it is told once. */
let registered: string | undefined;

/**
 * Gives the server this phone's push token and language. For a signed-in rider who allows
 * notifications only; otherwise the phone's own alarms stay in charge.
 */
export async function registerPush(lang: Language) {
  const id = projectId();
  if (!id || !(await getPermissionsAsync().catch(() => undefined))?.granted) return;
  let pushToken: string;
  try {
    pushToken = (await getExpoPushTokenAsync({ projectId: id })).data;
  } catch (error) {
    // As in a build without google-services.json.
    console.warn('Push notifications are not available', error);
    usePushReady.setState({ ready: false });
    return;
  }
  const told = `${pushToken} ${lang}`;
  if (told === registered) return;
  const platform = Platform.OS === 'ios' ? 'ios' : 'android';
  // Without a network it stays as it was, and the next start tries again.
  const ready = await alertsService.registerDevice({ pushToken, platform, lang }).catch(() => null);
  if (ready === null) return;
  registered = ready ? told : undefined;
  usePushReady.setState({ ready });
}

/**
 * An arrival push that comes while the app is open: the app shows its own alert instead. False when
 * the app has shown it already, as it does by itself when it follows the bus.
 */
export function showPushedArrival(data: Extract<PushData, { kind: 'trip' }>) {
  const { tripId, stopId, routeId, minutesBefore, tellIfLate, alertId, repeating } = data;
  const shown = getCurrentArrival();
  if (shown?.tripId === tripId && shown.stopId === stopId) return false;
  const saved = findTripAlert({ tripId, stopId });
  if (saved && saved.firedAt !== null) return false;
  if (saved) changeTripAlert(saved, { firedAt: new Date().toISOString() });
  const time = Date.parse(data.time);
  showArrival({ tripId, stopId, routeId, minutesBefore, tellIfLate, alertId, repeating, time });
  return true;
}
