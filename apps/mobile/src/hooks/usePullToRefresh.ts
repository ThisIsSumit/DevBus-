import type { QueryKey } from '@tanstack/react-query';
import { useState } from 'react';

import { haptics } from '../lib/haptics';
import { queryClient } from '../lib/queryClient';

/** Asks the server again for what the screen shows. Hidden screens wait until they are seen. */
export const refetch = (...keys: QueryKey[]) =>
  Promise.all(keys.map((queryKey) => queryClient.refetchQueries({ queryKey, type: 'active' })));

/**
 * For a list's RefreshControl. The spinner stays until the answers are in, whether or not they
 * came: a failed load shows its own message.
 */
export function usePullToRefresh(refresh: () => Promise<unknown>) {
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = () => {
    haptics.selection();
    setRefreshing(true);
    refresh()
      .catch(() => undefined)
      .finally(() => setRefreshing(false));
  };
  return { refreshing, onRefresh };
}
