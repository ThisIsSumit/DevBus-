import { useEffect, useRef } from 'react';

/** For ignoring an answer that arrives after the screen has closed. */
export function useMounted() {
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  return mounted;
}
