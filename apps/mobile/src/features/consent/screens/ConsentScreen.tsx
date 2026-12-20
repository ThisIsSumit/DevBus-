import { useLocalSearchParams } from 'expo-router';

import { LocationOffScreen } from './LocationOffScreen';
import { PromisesScreen } from './PromisesScreen';

/** The promises, then `/consent?denied=1` when location was refused, so Back returns to them. */
export function ConsentScreen() {
  const { denied } = useLocalSearchParams<{ denied?: string }>();
  return denied ? <LocationOffScreen /> : <PromisesScreen />;
}
