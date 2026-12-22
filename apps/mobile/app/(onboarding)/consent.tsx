import { lazyScreen } from '@/lib/lazyScreen';

type Screen = typeof import('@/features/consent/screens/ConsentScreen');

export default lazyScreen(
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => (require('@/features/consent/screens/ConsentScreen') as Screen).ConsentScreen,
);
