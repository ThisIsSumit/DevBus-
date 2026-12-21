import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo } from 'react';

/** What /share/[tripId] is opened with. */
export type ShareParams = {
  /** A live bus. Or with `departure`, the id of a line of the timetable. */
  tripId: string;
  /** Where the rider gets off. Without it, or once passed, the last stop. */
  stop?: string;
  /** "1" for a bus of the timetable that nobody shares yet. Then `route` and `direction` are set. */
  departure?: string;
  route?: string;
  direction?: string;
};

/**
 * For a screen that came between the rider and sharing a bus: goes back to that bus, and on to
 * sharing it. Missing when the screen was opened for another reason.
 */
export function useReturnToBus() {
  const router = useRouter();
  const params = useLocalSearchParams<ShareParams>();
  const { tripId, stop, departure, route, direction } = params;
  return useMemo(() => {
    if (!tripId) return undefined;
    const kept = { tripId, stop, departure, route, direction };
    return (share: boolean) => {
      // A bus of the timetable has no screen of its own: it was picked on the map.
      if (departure) router.dismissTo('/home');
      else router.dismissTo({ pathname: '/bus/[tripId]', params: { tripId, stop } });
      if (share) router.push({ pathname: '/share/[tripId]', params: kept });
    };
  }, [departure, direction, route, router, stop, tripId]);
}
