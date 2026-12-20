import type { PlaceName } from '@devbus/shared';
import { useMMKVString } from 'react-native-mmkv';

import { storage } from '@/lib/mmkv';

import { parseRecent, withRecent } from '../recent';

/** Kept on the phone. Both languages are saved, so the chips follow the language switch. */
export function useRecentSearches() {
  const [saved, setSaved] = useMMKVString('recentSearches', storage);
  const recent = parseRecent(saved);
  return {
    recent,
    remember: (place: PlaceName) => setSaved(JSON.stringify(withRecent(recent, place))),
  };
}
