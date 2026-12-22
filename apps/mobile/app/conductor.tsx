import { lazyScreen } from '@/lib/lazyScreen';

type Screen = typeof import('@/features/conductor/screens/ConductorScreen');

export default lazyScreen(
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => (require('@/features/conductor/screens/ConductorScreen') as Screen).ConductorScreen,
);
