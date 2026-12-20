import { QueryClient } from '@tanstack/react-query';
import { experimental_createQueryPersister } from '@tanstack/query-persist-client-core';

import { cache } from './mmkv';

export const queryClient = new QueryClient();

const KEPT_MS = 7 * 24 * 60 * 60_000;

/**
 * The `persister` of a query whose answer stays on the phone: it then shows at once the next time,
 * even without a network, and is brought up to date behind it. Each query is saved only when its own
 * answer arrives, so the live buses cost nothing here.
 */
export const { persisterFn: keepOnPhone } = experimental_createQueryPersister({
  storage: {
    getItem: (key) => cache.getString(key),
    setItem: (key, value) => cache.set(key, value),
    removeItem: (key) => void cache.remove(key),
  },
  maxAge: KEPT_MS,
  // Change it when the shape of a saved answer changes.
  buster: '1',
});
