import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

import { createAnnouncer } from '@/lib/announcer';

/** One for the app, so two arrival times on screen together still speak once a minute. */
const etaAnnouncer = createAnnouncer((text) => AccessibilityInfo.announceForAccessibility(text));

function useScreenReader() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isScreenReaderEnabled()
      .then((enabled) => live && setOn(enabled))
      .catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener('screenReaderChanged', setOn);
    return () => {
      live = false;
      subscription.remove();
    };
  }, []);
  return on;
}

/**
 * Tells a screen reader when an arrival time changes, at most once a minute. The first text is not
 * said: the screen reader reads it as the view comes into focus. Give it whole minutes, not seconds.
 */
export function useAnnounceEta(text: string | undefined) {
  const screenReader = useScreenReader();
  const known = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!screenReader || text === undefined) return;
    if (known.current === undefined) {
      known.current = text;
      return;
    }
    if (text === known.current) return;
    known.current = text;
    etaAnnouncer.update(text);
  }, [screenReader, text]);

  useEffect(() => () => etaAnnouncer.drop(), []);
}
