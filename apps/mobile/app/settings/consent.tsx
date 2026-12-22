import { lazyScreen } from '@/lib/lazyScreen';

type Screen = typeof import('@/features/settings/screens/ConsentHistoryScreen');

export default lazyScreen(() => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const screen = require('@/features/settings/screens/ConsentHistoryScreen') as Screen;
  return screen.ConsentHistoryScreen;
});
