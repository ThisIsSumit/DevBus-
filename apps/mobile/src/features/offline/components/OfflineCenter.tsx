import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';

import { sendWaitingReports } from '@/features/report/outbox';
import { timetableQuery } from '@/features/tracking/queries';
import { useAppActive } from '@/hooks/useAppActive';
import { reachesServer } from '@/lib/api';
import { useConnectivity } from '@/lib/connectivity';

/** Offline, how often to ask whether the server is there again. */
const ASK_EVERY_MS = 10_000;

/**
 * Keeps the timetable on the phone, notices when the network is back, and then sends the reports
 * that waited for it. Alerts look after their own: see AlertCenter.
 */
export function OfflineCenter() {
  const online = useConnectivity(({ online: reached }) => reached);
  const active = useAppActive();
  useQuery(timetableQuery);

  useEffect(() => {
    if (online || !active) return;
    void reachesServer();
    const timer = setInterval(() => void reachesServer(), ASK_EVERY_MS);
    return () => clearInterval(timer);
  }, [active, online]);

  useEffect(() => {
    if (online && active) {
      sendWaitingReports().catch((error: unknown) => console.warn('Waiting reports', error));
    }
  }, [active, online]);

  return null;
}
