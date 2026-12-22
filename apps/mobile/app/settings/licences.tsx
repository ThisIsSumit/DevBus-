import { lazyScreen } from '@/lib/lazyScreen';

type Screen = typeof import('@/features/settings/screens/LicencesScreen');

export default lazyScreen(
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => (require('@/features/settings/screens/LicencesScreen') as Screen).LicencesScreen,
);
