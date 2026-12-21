import { useEffect } from 'react';

import { useAppActive } from '@/hooks/useAppActive';

import { sendView } from '../api/views';

/** The server keeps views by the minute. */
const VIEW_EVERY_MS = 60_000;

/** While a live bus is on the screen, once a minute. */
export function useTripView(tripId: string, shown: boolean) {
  const active = useAppActive();
  useEffect(() => {
    if (!shown || !active) return;
    const view = () =>
      void sendView(tripId).catch(() => {
        // Only a number on the impact screen of the riders: never worth an error.
      });
    view();
    const timer = setInterval(view, VIEW_EVERY_MS);
    return () => clearInterval(timer);
  }, [active, shown, tripId]);
}
