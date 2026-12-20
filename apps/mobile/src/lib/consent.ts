import { storage } from './mmkv';

/** Raise this when the promises on the consent screen change, so everyone is asked again. */
export const CONSENT_VERSION = 1;

const VERSION_KEY = 'consentVersion';
const TIME_KEY = 'consentAt';

export function saveConsent() {
  storage.set(VERSION_KEY, CONSENT_VERSION);
  storage.set(TIME_KEY, new Date().toISOString());
}

/** Agreed to the current version. Location permission is separate and can be taken away later. */
export function hasConsent() {
  return storage.getNumber(VERSION_KEY) === CONSENT_VERSION;
}
