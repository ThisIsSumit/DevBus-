import { lazyScreen } from '@/lib/lazyScreen';

type Screen = typeof import('@/features/sharing/screens/SharingScreen');

export default lazyScreen(
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => (require('@/features/sharing/screens/SharingScreen') as Screen).SharingScreen,
);
