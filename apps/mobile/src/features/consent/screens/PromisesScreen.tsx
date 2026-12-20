import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { saveConsent } from '@/lib/consent';
import { requestLocation } from '@/lib/location';

import { ConsentLayout } from '../components/ConsentLayout';
import { PromiseRow } from '../components/PromiseRow';
import { useLeaveConsent } from '../hooks/useLeaveConsent';

export function PromisesScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const params = useLocalSearchParams<{ tripId?: string; stop?: string }>();
  const leave = useLeaveConsent();
  const asking = useRef(false);

  const allow = async () => {
    if (asking.current) return;
    asking.current = true;
    const granted = await requestLocation().catch(() => false);
    asking.current = false;

    if (granted) {
      saveConsent();
      leave(true);
    } else {
      router.push({ pathname: '/consent', params: { ...params, denied: '1' } });
    }
  };

  return (
    <ConsentLayout
      bus
      title={t('consent.title')}
      body={t('consent.body')}
      primary={{ label: t('consent.allow'), onPress: allow }}
      secondary={{ label: t('consent.look'), onPress: () => leave(false) }}
    >
      <PromiseRow
        icon="clockLarge"
        title={t('consent.duringTrip')}
        detail={t('consent.duringTripDetail')}
      />
      <PromiseRow
        icon="eyeOff"
        title={t('consent.neverYou')}
        detail={t('consent.neverYouDetail')}
      />
      <PromiseRow icon="trash" title={t('consent.deleted')} detail={t('consent.deletedDetail')} />
    </ConsentLayout>
  );
}
