import { lazyScreen } from '@/lib/lazyScreen';

type Screen = typeof import('@/features/alerts/screens/AlertsScreen');

export default lazyScreen(
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => (require('@/features/alerts/screens/AlertsScreen') as Screen).AlertsScreen,
);
