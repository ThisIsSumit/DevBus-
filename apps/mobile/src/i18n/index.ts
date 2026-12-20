import { createInstance } from 'i18next';
import { initReactI18next, useTranslation } from 'react-i18next';

import { storage } from '@/lib/mmkv';

import en from './en.json';
import hi from './hi.json';

export type Language = 'en' | 'hi';

const LANGUAGE_KEY = 'language';

export const i18n = createInstance();

i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, hi: { translation: hi } },
  lng: storage.getString(LANGUAGE_KEY) === 'hi' ? 'hi' : 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

/** Changes every translated text at once, and is kept for later launches. */
export function setLanguage(language: Language) {
  storage.set(LANGUAGE_KEY, language);
  void i18n.changeLanguage(language);
}

export function useLanguage(): Language {
  return useTranslation().i18n.language === 'hi' ? 'hi' : 'en';
}
