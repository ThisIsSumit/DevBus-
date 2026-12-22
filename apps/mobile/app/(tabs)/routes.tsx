import { lazyScreen } from '@/lib/lazyScreen';

type Screen = typeof import('@/features/routes/screens/RoutesScreen');

export default lazyScreen(
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => (require('@/features/routes/screens/RoutesScreen') as Screen).RoutesScreen,
);
