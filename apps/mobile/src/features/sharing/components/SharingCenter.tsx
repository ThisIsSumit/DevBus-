import { usePathname, useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';

import { useAppActive } from '@/hooks/useAppActive';

import { useFinishSharing } from '../hooks/useFinishSharing';
import { SEND_EVERY_MS } from '../sender';
import { runningShare, useShare } from '../share';
import { checkSharing, continueSharing } from '../sharing';

const quietly = (run: () => Promise<void>) =>
  void run().catch((error: unknown) => console.warn('Sharing', error));

/** Looks after the shared trip while the app is open, whatever screen that is on. */
export function SharingCenter() {
  const share = useShare();
  const router = useRouter();
  const finish = useFinishSharing();
  const active = useAppActive();
  // The splash screen first opens its own next screen.
  const started = usePathname() !== '/';
  const open = active && started;

  const shared = share !== undefined;
  useEffect(() => {
    if (!open || !shared) return;
    quietly(continueSharing);
    const timer = setInterval(() => quietly(checkSharing), SEND_EVERY_MS);
    return () => clearInterval(timer);
  }, [open, shared]);

  // The app was closed during the trip. Its bus may be hard to find again from the map.
  const returned = useRef(false);
  useEffect(() => {
    if (!started || returned.current) return;
    returned.current = true;
    const running = runningShare();
    if (running && !running.replay) {
      router.push({ pathname: '/share/[tripId]', params: { tripId: running.busId } });
    }
  }, [router, started]);

  const over = share?.ended !== undefined && !share.seen;
  useEffect(() => {
    if (open && over) quietly(finish);
  }, [finish, open, over]);

  return null;
}
