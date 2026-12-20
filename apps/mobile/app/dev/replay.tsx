import { Unmatched } from 'expo-router';

import { ReplayScreen } from '@/features/sharing/replay/ReplayScreen';

/** Development builds only; in production the route behaves as if it does not exist. */
export default function DevReplayRoute() {
  return __DEV__ ? <ReplayScreen /> : <Unmatched />;
}
