import { useMemo, type ReactNode } from 'react';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';

import { useConnectivity } from '@/lib/connectivity';

import { OFFLINE_BANNER_HEIGHT, OfflineBanner } from './OfflineBanner';

/**
 * Around every screen. While offline the banner takes the top of the screen, and every screen
 * places its content below it, as if the status bar were that much taller: so the banner covers no
 * search field or back button, and no screen needs to know of it.
 */
export function OfflineFrame({ children }: { children: ReactNode }) {
  const online = useConnectivity(({ online: reached }) => reached);
  const insets = useSafeAreaInsets();
  const inside = useMemo(
    () => (online ? insets : { ...insets, top: insets.top + OFFLINE_BANNER_HEIGHT }),
    [insets, online],
  );
  return (
    <SafeAreaInsetsContext.Provider value={inside}>
      {children}
      <OfflineBanner visible={!online} top={insets.top} />
    </SafeAreaInsetsContext.Provider>
  );
}
