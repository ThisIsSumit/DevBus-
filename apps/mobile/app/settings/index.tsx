import { lazyScreen } from '@/lib/lazyScreen';

type Screen = typeof import('@/features/settings/screens/SettingsScreen');

export default lazyScreen(
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => (require('@/features/settings/screens/SettingsScreen') as Screen).SettingsScreen,
);
