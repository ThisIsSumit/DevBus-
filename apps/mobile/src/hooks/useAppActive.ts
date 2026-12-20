import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/** Whether the app is on screen. Timers of a hidden app may still run, unseen. */
export function useAppActive() {
  const [active, setActive] = useState(() => AppState.currentState !== 'background');
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => setActive(state === 'active'));
    return () => listener.remove();
  }, []);
  return active;
}
