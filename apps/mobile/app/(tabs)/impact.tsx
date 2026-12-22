import { lazyScreen } from '@/lib/lazyScreen';

type Screen = typeof import('@/features/impact/screens/ImpactScreen');

export default lazyScreen(
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => (require('@/features/impact/screens/ImpactScreen') as Screen).ImpactScreen,
);
