import { storage } from './mmkv';

/** Raise this when the promises on the consent screen change, so everyone is asked again. */
export const CONSENT_VERSION = 1;

const VERSION_KEY = 'consentVersion';
const TIME_KEY = 'consentAt';
const HISTORY_KEY = 'consentHistory';

/** Each time the rider agreed, newest last. Kept on the phone only, like the consent itself. */
export type ConsentRecord = { version: number; at: string };

export function saveConsent(now = new Date()) {
  const at = now.toISOString();
  storage.set(VERSION_KEY, CONSENT_VERSION);
  storage.set(TIME_KEY, at);
  storage.set(HISTORY_KEY, JSON.stringify([...consentHistory(), { version: CONSENT_VERSION, at }]));
}

/** Agreed to the current version. Location permission is separate and can be taken away later. */
export function hasConsent() {
  return storage.getNumber(VERSION_KEY) === CONSENT_VERSION;
}

export function consentHistory(): ConsentRecord[] {
  try {
    const saved: unknown = JSON.parse(storage.getString(HISTORY_KEY) ?? 'null');
    if (Array.isArray(saved)) return saved.filter(isRecord);
  } catch {
    // Unreadable: fall back to the last time, as before there was a history.
  }
  // Agreed before the history was kept.
  const version = storage.getNumber(VERSION_KEY);
  const at = storage.getString(TIME_KEY);
  return version !== undefined && at ? [{ version, at }] : [];
}

const isRecord = (value: unknown): value is ConsentRecord =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as ConsentRecord).version === 'number' &&
  typeof (value as ConsentRecord).at === 'string';
