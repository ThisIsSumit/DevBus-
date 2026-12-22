import { lazyScreen } from '@/lib/lazyScreen';

type Screen = typeof import('@/features/search/screens/SearchScreen');

export default lazyScreen(
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => (require('@/features/search/screens/SearchScreen') as Screen).SearchScreen,
);
