import { useMMKVString } from 'react-native-mmkv';

import { storage } from '@/lib/mmkv';

import { parseSaved, toggled } from '../savedRoutes';

/** Kept on the phone. */
export function useSavedRoutes() {
  const [value, setValue] = useMMKVString('savedRoutes', storage);
  const saved = parseSaved(value);
  return {
    saved,
    toggle: (routeId: string) => setValue(JSON.stringify(toggled(saved, routeId))),
  };
}
