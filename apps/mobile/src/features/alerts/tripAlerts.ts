import { create } from 'zustand';
import { useShallow } from 'zustand/react/shallow';

import { storage } from '@/lib/mmkv';

import { isNetworkError } from '../../lib/connectivity';

import { alertsService } from './api';
import { parseAlerts, type SavedAlert } from './savedAlert';

const KEY = 'tripAlerts';

/**
 * Kept on the phone, and for a signed-in rider also on the server, so a push comes while the app is
 * closed. The phone's own alarms work without the server.
 */
const useTripAlerts = create<{ alerts: SavedAlert[] }>(() => ({
  alerts: parseAlerts(storage.getString(KEY), Date.now()),
}));
useTripAlerts.subscribe(({ alerts }) => storage.set(KEY, JSON.stringify(alerts)));

export const useAllTripAlerts = () => useTripAlerts(({ alerts }) => alerts);

/** Routes with a bus that still has an alert to come. The list stays the same while they do. */
export const useFollowedRoutes = () =>
  useTripAlerts(
    useShallow(({ alerts }) => {
      const waiting = alerts.filter(({ firedAt }) => firedAt === null);
      return [...new Set(waiting.map(({ routeId }) => routeId))].sort();
    }),
  );

type Place = Pick<SavedAlert, 'tripId' | 'stopId'>;

const isFor =
  ({ tripId, stopId }: Place) =>
  (alert: SavedAlert) =>
    alert.tripId === tripId && alert.stopId === stopId;

export function useTripAlert(tripId: string, stopId: string) {
  return useTripAlerts(({ alerts }) => alerts.find(isFor({ tripId, stopId })));
}

export type WantedAlert = Place &
  Pick<SavedAlert, 'routeId' | 'minutesBefore' | 'tellIfLate' | 'snoozedUntil'>;

const MINUTE = 60_000;

/** One alert for each bus and stop: setting another replaces it. */
export function setTripAlert({
  tripId,
  routeId,
  stopId,
  minutesBefore,
  tellIfLate,
  snoozedUntil,
  serverId,
}: WantedAlert & Pick<SavedAlert, 'serverId'>) {
  const before = findTripAlert({ tripId, stopId });
  const alert: SavedAlert = {
    kind: 'trip',
    id: `${tripId} ${stopId}`,
    tripId,
    routeId,
    stopId,
    minutesBefore,
    tellIfLate,
    snoozedUntil,
    firedAt: null,
    savedAt: Date.now(),
    serverId: serverId ?? before?.serverId,
  };
  useTripAlerts.setState(({ alerts }) => ({
    alerts: [...alerts.filter((other) => !isFor(alert)(other)), alert],
  }));
  // Saving a snoozed alert would let it go off again at once. The server re-arms its own, and one
  // it does not have is left to the phone's alarm.
  if (!snoozedUntil) void upload(alert);
  else if (alert.serverId) {
    const minutes = Math.max(1, Math.round((snoozedUntil - Date.now()) / MINUTE));
    snoozeOnServer(alert.serverId, tripId, minutes);
  }
}

/** Snoozes an alert the server has, also one that repeats, which the phone does not keep. */
export function snoozeOnServer(serverId: string, tripId: string, minutes: number) {
  alertsService
    .snoozeAlert(serverId, { tripId, minutes })
    .catch((error: unknown) => console.warn('Could not snooze the alert', error));
}

/** Also from the server. */
export function removeTripAlert(place: Place) {
  const serverId = findTripAlert(place)?.serverId;
  forgetTripAlert(place);
  if (serverId) deleteOnServer(serverId);
}

const DELETES_KEY = 'tripAlertDeletes';

/** Server ids of alerts removed without a network: the server would push for them all the same. */
function waitingDeletes(): string[] {
  try {
    const ids: unknown = JSON.parse(storage.getString(DELETES_KEY) ?? '[]');
    return Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

function deleteOnServer(serverId: string) {
  const keep = (ids: string[]) => storage.set(DELETES_KEY, JSON.stringify(ids));
  alertsService
    .deleteAlert(serverId)
    .then(() => keep(waitingDeletes().filter((id) => id !== serverId)))
    .catch((error: unknown) => {
      // Tried again when the network is back. Any other answer will not change by asking again.
      if (isNetworkError(error)) keep([...new Set([...waitingDeletes(), serverId])]);
      else keep(waitingDeletes().filter((id) => id !== serverId));
      console.warn('Could not delete the alert', error);
    });
}

/** From the phone only: its bus has gone. */
export function forgetTripAlert(place: Place) {
  useTripAlerts.setState(({ alerts }) => ({
    alerts: alerts.filter((alert) => !isFor(place)(alert)),
  }));
}

/** When the account is deleted. Their reminders go with them: see useTripReminders. */
export function forgetAllTripAlerts() {
  useTripAlerts.setState({ alerts: [] });
  storage.remove(DELETES_KEY);
}

export const findTripAlert = (place: Place) => useTripAlerts.getState().alerts.find(isFor(place));

/** Saves it on the server, which answers with its own id. Without a network it waits for later. */
async function upload(alert: SavedAlert) {
  const { tripId, stopId, minutesBefore, tellIfLate } = alert;
  try {
    const saved = await alertsService.saveAlert({ tripId, stopId, minutesBefore, tellIfLate });
    // Changed or removed in the meantime: that change is on its way.
    if (!saved || findTripAlert(alert)?.savedAt !== alert.savedAt) return;
    changeTripAlert(alert, { serverId: saved.id });
  } catch (error) {
    console.warn('Could not save the alert', error);
  }
}

/**
 * Alerts still to come that the server does not have yet, as when they were set offline, and those
 * removed offline that it still has.
 */
export function uploadWaiting() {
  for (const alert of useTripAlerts.getState().alerts) {
    if (!alert.serverId && alert.firedAt === null && !alert.snoozedUntil) void upload(alert);
  }
  waitingDeletes().forEach(deleteOnServer);
}

export function changeTripAlert(
  place: Place,
  change: Partial<Pick<SavedAlert, 'firedAt' | 'expectedAt' | 'toldLate' | 'serverId'>>,
) {
  useTripAlerts.setState(({ alerts }) => ({
    alerts: alerts.map((alert) => (isFor(place)(alert) ? { ...alert, ...change } : alert)),
  }));
}
