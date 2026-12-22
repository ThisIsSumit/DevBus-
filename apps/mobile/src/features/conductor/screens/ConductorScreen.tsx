import type { Route } from '@devbus/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { useRoutes } from '@/features/tracking/hooks/useTransit';
import { typeFor } from '@/theme/hindi';
import { colors, space, type } from '@/theme/tokens';

import { DutyPanel } from '../components/DutyPanel';
import { VerifyStep } from '../components/VerifyStep';
import { useDuty } from '../hooks/useDuty';
import { goOffDuty, goOnDuty, type DutyProblem } from '../onDuty';

export function ConductorScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  /** "verify" shows that step again to a conductor who is already verified. */
  const { step } = useLocalSearchParams<{ step?: string }>();
  const { data: routes = [] } = useRoutes();
  const { duty, setDuty } = useDuty();
  const [problem, setProblem] = useState<DutyProblem>();
  const title = t('impact.conductor');

  const route = routes.find(({ id }) => id === duty?.routeId);
  const verifying = step === 'verify' || !duty || (routes.length > 0 && !route);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/impact'));

  const changeDuty = async (next: Route, onDuty: boolean) => {
    setProblem(undefined);
    if (!onDuty) return goOffDuty(next.id);
    const found = await goOnDuty(next);
    // Sharing needs the rider's yes, and the phone's location.
    if (found === 'noConsent' || found === 'notAllowed') {
      const denied = found === 'notAllowed' ? { denied: '1' } : {};
      router.push({ pathname: '/consent', params: { next: 'conductor', ...denied } });
    } else setProblem(found);
  };

  const start = (routeId: string) => {
    const verified = routes.find(({ id }) => id === routeId);
    setDuty({ routeId, onDuty: false });
    if (verified) void changeDuty(verified, true);
    if (step !== 'verify') return;
    // The panel is already there, underneath this step.
    if (router.canGoBack()) router.back();
    else router.replace('/conductor');
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.screen}>
      <View style={[styles.header, { marginTop: insets.top }]}>
        <IconButton icon="back" accessibilityLabel={t('bus.back')} onPress={back} />
        <Text
          accessibilityRole={verifying ? 'text' : 'header'}
          style={[typeFor(type.cardTitle, title), styles.title]}
        >
          {title}
        </Text>
      </View>
      <ScrollView
        alwaysBounceVertical={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space[6] }]}
      >
        {verifying ? (
          <View style={styles.verify}>
            <VerifyStep routes={routes} routeId={duty?.routeId} onVerified={start} />
          </View>
        ) : route ? (
          <DutyPanel
            route={route}
            onDuty={duty.onDuty}
            onChange={(onDuty) => void changeDuty(route, onDuty)}
            problem={problem === 'noConsent' || problem === 'notAllowed' ? undefined : problem}
            onVerifyAgain={() =>
              router.push({ pathname: '/conductor', params: { step: 'verify' } })
            }
          />
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingTop: 8,
    paddingHorizontal: 10,
  },
  title: { flex: 1, marginTop: 1.4, color: colors.ink },
  content: { paddingTop: 8, paddingHorizontal: space[5] },
  verify: { paddingTop: 8 },
});
