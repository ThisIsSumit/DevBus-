import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, Linking } from 'react-native';

import { saveConsent } from '@/lib/consent';
import { isLocationAllowed } from '@/lib/location';

import { ConsentLayout } from '../components/ConsentLayout';
import { PromiseRow } from '../components/PromiseRow';
import { useLeaveConsent } from '../hooks/useLeaveConsent';

export function LocationOffScreen() {
  const { t } = useTranslation();
  const leave = useLeaveConsent();

  // Coming back from Settings with location turned on finishes what "Allow" started.
  useEffect(() => {
    let left = false;
    const subscription = AppState.addEventListener('change', async (state) => {
      if (state !== 'active' || !(await isLocationAllowed().catch(() => false)) || left) return;
      left = true;
      saveConsent();
      leave(true);
    });
    return () => {
      left = true;
      subscription.remove();
    };
  }, [leave]);

  return (
    <ConsentLayout
      bus={false}
      title={t('locationOff.title')}
      body={t('locationOff.body')}
      primary={{
        label: t('locationOff.openSettings'),
        onPress: () => void Linking.openSettings().catch(() => undefined),
      }}
      secondary={{ label: t('consent.look'), onPress: () => leave(false) }}
    >
      <PromiseRow icon="pin" title={t('locationOff.step')} detail={t('locationOff.stepDetail')} />
    </ConsentLayout>
  );
}
