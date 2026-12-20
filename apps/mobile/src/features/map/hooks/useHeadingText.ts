import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import type { Heading } from '@/features/tracking/arrivals';
import { useLanguage } from '@/i18n';

/** "From Una", "To Chandigarh", or "Una → Hamirpur" at a stop on the way. */
export function useHeadingText() {
  const { t } = useTranslation();
  const language = useLanguage();
  return useCallback(
    (heading: Heading) =>
      heading.kind === 'through'
        ? t('home.through', { from: heading.from[language], to: heading.to[language] })
        : t(`home.${heading.kind}`, { town: heading.town[language] }),
    [language, t],
  );
}
