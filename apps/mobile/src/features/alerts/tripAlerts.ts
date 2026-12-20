import { create } from 'zustand';
import { useShallow } from 'zustand/react/shallow';

import { storage } from '@/lib/mmkv';

import { parseAlerts, type SavedAlert } from './savedAlert';

const KEY = 'tripAlerts';

/** Kept on the phone. Later also POST and DELETE /alerts, so a push comes when the app is closed. */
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

/** One alert for each bus and stop: setting another replaces it. */
export function setTripAlert({
  tripId,
  routeId,
  stopId,
  minutesBefore,
  tellIfLate,
  snoozedUntil,
}: WantedAlert) {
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
  };
  useTripAlerts.setState(({ alerts }) => ({
    alerts: [...alerts.filter((other) => !isFor(alert)(other)), alert],
  }));
}

export function removeTripAlert(place: Place) {
  useTripAlerts.setState(({ alerts }) => ({
    alerts: alerts.filter((alert) => !isFor(place)(alert)),
  }));
}

export function changeTripAlert(
  place: Place,
  change: Partial<Pick<SavedAlert, 'firedAt' | 'expectedAt' | 'toldLate'>>,
) {
  useTripAlerts.setState(({ alerts }) => ({
    alerts: alerts.map((alert) => (isFor(place)(alert) ? { ...alert, ...change } : alert)),
  }));
}
