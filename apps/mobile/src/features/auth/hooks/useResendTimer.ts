import { useCallback, useEffect, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

const WAIT_SECONDS = 30;
/** With Reduce Motion on, the time changes every 10 seconds instead of every second. */
const REDUCED_STEP = 10;

/** Counts to a fixed moment, so time spent in another app reading the SMS still counts. */
export function useResendTimer() {
  const reduceMotion = useReducedMotion();
  const [endsAt, setEndsAt] = useState(() => Date.now() + WAIT_SECONDS * 1000);
  const [secondsLeft, setSecondsLeft] = useState(WAIT_SECONDS);

  useEffect(() => {
    const timer = setInterval(() => {
      const left = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left === 0) clearInterval(timer);
    }, 250);
    return () => clearInterval(timer);
  }, [endsAt]);

  const restart = useCallback(() => {
    setEndsAt(Date.now() + WAIT_SECONDS * 1000);
    setSecondsLeft(WAIT_SECONDS);
  }, []);

  const shown = reduceMotion ? Math.ceil(secondsLeft / REDUCED_STEP) * REDUCED_STEP : secondsLeft;
  return { secondsLeft: shown, restart };
}
