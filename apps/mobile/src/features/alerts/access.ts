import {
  getExactAlarmPermissionsAsync,
  getPermissionsAsync,
  requestExactAlarmPermissionsAsync,
  requestPermissionsAsync,
} from 'expo-notifications';
import { Linking } from 'react-native';
import { create } from 'zustand';

import { i18n } from '@/i18n';
import { storage } from '@/lib/mmkv';

import { forgetScheduled } from './notifications';
import { registerPush } from './push';

const ASKED_KEY = 'askedExactAlarms';

type Access = {
  /** Undefined until the phone has answered. */
  notifications?: boolean;
  /** Whether alarms ring on the minute. Without it Android may hold them back. */
  exact?: boolean;
  /** The explanation before the phone's own settings screen is open. */
  explaining: boolean;
};

export const useAlertAccess = create<Access>(() => ({ explaining: false }));

/** What the phone allows now. It can change in its settings at any time. */
export async function refreshAccess() {
  const [notifications, exact] = await Promise.all([
    getPermissionsAsync(),
    getExactAlarmPermissionsAsync(),
  ]);
  if (exact.granted && useAlertAccess.getState().exact === false) forgetScheduled();
  useAlertAccess.setState({
    notifications: notifications.granted,
    // An app that may not even ask has nothing to offer the rider.
    exact: exact.granted || !exact.canAskAgain,
  });
  return notifications;
}

/** Nothing here may stop the rider from using the app. */
const quietly = (run: () => Promise<void>) => () => void run().catch(() => undefined);

/** Call when the rider turns an alert on: the moment the question makes sense. */
export const askToNotify = quietly(ask);

async function ask() {
  const { granted, canAskAgain } = await refreshAccess();
  if (!granted && canAskAgain) {
    await requestPermissionsAsync();
    await refreshAccess();
  }
  const { notifications, exact } = useAlertAccess.getState();
  // The rider may have signed in since the app started.
  if (notifications) void registerPush(i18n.language === 'hi' ? 'hi' : 'en');
  if (notifications && exact === false && !storage.getBoolean(ASKED_KEY)) {
    useAlertAccess.setState({ explaining: true });
  }
}

/** Only once by itself. Afterwards the Alerts tab offers it. */
export function closeExplanation() {
  storage.set(ASKED_KEY, true);
  useAlertAccess.setState({ explaining: false });
}

export const allowExactAlarms = quietly(async () => {
  closeExplanation();
  await requestExactAlarmPermissionsAsync();
  await refreshAccess();
});

/** Asks, or opens the phone's settings when Android no longer lets the app ask. */
export const allowNotifications = quietly(async () => {
  const { canAskAgain } = await refreshAccess();
  if (canAskAgain) await ask();
  else await Linking.openSettings();
});
