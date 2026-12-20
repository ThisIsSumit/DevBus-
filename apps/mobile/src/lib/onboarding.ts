import { storage } from './mmkv';

const DONE_KEY = 'onboardingDone';

export function isOnboardingDone() {
  return storage.getBoolean(DONE_KEY) ?? false;
}

/** Later launches then go straight from the splash to home. */
export function markOnboardingDone() {
  storage.set(DONE_KEY, true);
}
