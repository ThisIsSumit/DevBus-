import { lazyScreen } from '@/lib/lazyScreen';

type Screen = typeof import('@/features/auth/screens/LoginScreen');

export default lazyScreen(
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => (require('@/features/auth/screens/LoginScreen') as Screen).LoginScreen,
);
