import { useRouter, type Href } from 'expo-router';
import { useCallback } from 'react';

/** Opens a screen with nothing behind it, so the back button leaves the app. */
export function useOpenAsRoot() {
  const router = useRouter();
  return useCallback(
    (href: Href) => {
      if (router.canDismiss()) router.dismissAll();
      router.replace(href);
    },
    [router],
  );
}
