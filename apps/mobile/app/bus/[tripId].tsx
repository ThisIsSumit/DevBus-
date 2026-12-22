import { lazyScreen } from '@/lib/lazyScreen';

type Screen = typeof import('@/features/bus/screens/LiveBusScreen');

export default lazyScreen(
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => (require('@/features/bus/screens/LiveBusScreen') as Screen).LiveBusScreen,
);
