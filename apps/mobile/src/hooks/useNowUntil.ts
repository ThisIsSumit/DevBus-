import { useEffect, useState } from 'react';

/**
 * The current time, refreshed each time a whole `step` is left until `target`. A countdown then
 * changes exactly on the second. A plain interval drifts, and now and then skips one.
 */
export function useNowUntil(target: number, step: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const wait = () => {
      const part = (target - Date.now()) % step;
      timer = setTimeout(tick, part > 0 ? part : part + step);
    };
    const tick = () => {
      setNow(Date.now());
      wait();
    };
    wait();
    return () => clearTimeout(timer);
  }, [step, target]);
  return now;
}
