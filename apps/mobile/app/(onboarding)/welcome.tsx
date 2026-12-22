import { lazyScreen } from '@/lib/lazyScreen';

type Screen = typeof import('@/features/onboarding/screens/OnboardingScreen');

export default lazyScreen(
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => (require('@/features/onboarding/screens/OnboardingScreen') as Screen).OnboardingScreen,
);
