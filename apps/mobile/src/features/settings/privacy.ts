import { Directory } from 'expo-file-system';

import { consentHistory } from '../../lib/consent';
import { isOnline } from '../../lib/connectivity';
import { storage } from '../../lib/mmkv';
import { queryClient } from '../../lib/queryClient';
import { clearSession, getSession } from '../../lib/session';
import { forgetAllTripAlerts } from '../alerts/tripAlerts';
import { goOffDuty, onDutyRoute } from '../conductor/onDuty';
import { forgetWaitingReports } from '../report/outbox';
import { forgetWaitingPoints } from '../sharing/outbox';
import { runningShare } from '../sharing/share';
import { endSharing } from '../sharing/sharing';

import { privacyService } from './api/privacyService';
import { useBatterySaver } from './batterySaver';

/** What only this phone keeps: never sent to the server. */
const PHONE_KEYS = ['tripAlerts', 'savedRoutes', 'recentSearches'] as const;
/** The rider's own, so they go with the account. Settings such as the language stay. */
const ACCOUNT_KEYS = [
  ...PHONE_KEYS,
  'tripAlertDeletes',
  'duty',
  'dutyPlan',
  'dutyRoute',
  'pushReady',
  'share',
  'shareRoute',
];

const readJson = (key: string): unknown => {
  try {
    return JSON.parse(storage.getString(key) ?? 'null');
  } catch {
    return storage.getString(key) ?? null;
  }
};

/** Everything about the rider: what the server keeps, if signed in, and what this phone keeps. */
export async function collectMyData(now = new Date()) {
  const signedIn = (await getSession()) !== undefined;
  return {
    exportedAt: now.toISOString(),
    server: signedIn ? await privacyService.exportData() : null,
    onThisPhone: {
      language: storage.getString('language') ?? 'en',
      batterySaver: useBatterySaver.getState().on,
      consentHistory: consentHistory(),
      ...Object.fromEntries(PHONE_KEYS.map((key) => [key, readJson(key)])),
    },
  };
}

/** Asks where to save it. Undefined when the rider closed the folder picker. */
export async function downloadMyData(now = new Date()) {
  const data = await collectMyData(now);
  let folder: Directory;
  try {
    folder = await Directory.pickDirectoryAsync();
  } catch {
    return undefined;
  }
  const name = `devbus-data-${now.toISOString().slice(0, 10)}.json`;
  const file = folder.createFile(name, 'application/json');
  file.write(JSON.stringify(data, null, 2));
  return name;
}

export class OfflineError extends Error {}

/**
 * Deletes the account on the server, then everything of it on this phone. Sharing and duty end
 * first, so no point is sent for an account that is gone. Throws if the server could not do it.
 */
export async function deleteAccount() {
  if (!isOnline()) throw new OfflineError('No network');
  if (runningShare()) await endSharing('rider');
  const dutyRoute = onDutyRoute();
  if (dutyRoute) await goOffDuty(dutyRoute);
  await privacyService.deleteAccount();

  await clearSession();
  forgetAllTripAlerts();
  forgetWaitingReports();
  forgetWaitingPoints();
  for (const key of ACCOUNT_KEYS) storage.remove(key);
  queryClient.clear();
}
