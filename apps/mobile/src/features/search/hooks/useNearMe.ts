import type { Position } from '@devbus/shared';
import { useCallback, useEffect, useRef, useState } from 'react';

import { getPosition, requestLocation } from '@/lib/location';

export type NearMe =
  { status: 'idle' | 'finding' | 'off' | 'failed' } | { status: 'found'; position: Position };

/** Asks for location only when `find` is called. The position stays on the phone. */
export function useNearMe() {
  const [nearMe, setNearMe] = useState<NearMe>({ status: 'idle' });
  // Answers to an older request, or after `clear`, are ignored.
  const request = useRef(0);

  const find = useCallback(async () => {
    const id = ++request.current;
    const answer = (next: NearMe) => {
      if (id === request.current) setNearMe(next);
    };
    answer({ status: 'finding' });
    try {
      if (await requestLocation()) answer({ status: 'found', position: await getPosition() });
      else answer({ status: 'off' });
    } catch {
      answer({ status: 'failed' });
    }
  }, []);

  const clear = useCallback(() => {
    request.current++;
    setNearMe({ status: 'idle' });
  }, []);

  useEffect(
    () => () => {
      request.current++;
    },
    [],
  );

  return { nearMe, find, clear };
}
