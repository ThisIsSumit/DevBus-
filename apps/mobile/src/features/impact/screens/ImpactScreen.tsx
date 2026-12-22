import type { Impact } from '@devbus/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PopIn } from '@/components/motion';
import { Button, IconButton } from '@/components/ui';
import { refreshControl } from '@/components/ui/refreshControl';
import { StateMessage } from '@/components/ui/StateMessage';
import { Text } from '@/components/ui/Text';
import { useRoutes } from '@/features/tracking/hooks/useTransit';
import { useNow } from '@/hooks/useNow';
import { usePullToRefresh } from '@/hooks/usePullToRefresh';
import { typeFor } from '@/theme/hindi';
import { colors, space, type } from '@/theme/tokens';

import { BadgeGrid } from '../components/BadgeGrid';
import { ConductorRow } from '../components/ConductorRow';
import { Confetti } from '../components/Confetti';
import { ImpactBones } from '../components/ImpactBones';
import { StatTile } from '../components/StatTile';
import { TripCompleteCard } from '../components/TripCompleteCard';
import { WeekCard } from '../components/WeekCard';
import { useImpact } from '../hooks/useImpact';
import { weekOf } from '../week';

const HEADER_TOP = 6;
/** From the top of the screen to the middle of the trip-complete card. */
const BURST = 170;

export function ImpactScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  /** When a trip was just ended: another value for each one, so each is celebrated once. */
  const { finished } = useLocalSearchParams<{ finished?: string }>();
  const { data, isError, refetch } = useImpact();

  const title = t('impact.title');
  const pull = usePullToRefresh(() => refetch());

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + HEADER_TOP }]}
        refreshControl={refreshControl({ ...pull, offset: insets.top })}
      >
        <View style={styles.header}>
          <Text accessibilityRole="header" style={[typeFor(type.title, title), styles.ink]}>
            {title}
          </Text>
          <IconButton
            icon="sun"
            variant="outlined"
            accessibilityLabel={t('impact.settings')}
            onPress={() => router.push('/settings')}
          />
        </View>

        {data ? (
          // A new key plays the entrances again.
          <Summary key={finished} impact={data} finished={finished !== undefined} />
        ) : isError ? (
          <StateMessage
            icon="people"
            tone="problem"
            title={t('impact.failedTitle')}
            detail={t('state.checkConnection')}
            action={{ label: t('bus.retry'), onPress: () => void refetch() }}
            style={styles.failed}
          />
        ) : (
          <ImpactBones />
        )}

        <View style={styles.conductor}>
          <ConductorRow onPress={() => router.push('/conductor')} />
        </View>
        <Button
          label={t('impact.back')}
          size={54}
          compactLabel
          onPress={() => router.navigate('/home')}
          style={styles.back}
        />
      </ScrollView>

      {finished && data ? <Confetti key={finished} top={insets.top + BURST} /> : null}
    </View>
  );
}

function Summary({ impact, finished }: { impact: Impact; finished: boolean }) {
  const { t } = useTranslation();
  const { data: routes } = useRoutes();
  const now = useNow(60_000);
  const { peopleHelped, tripsShared, streakDays, sharedDates, badges, lastTrip } = impact;
  const badgesTitle = t('impact.badges');
  return (
    <>
      <PopIn style={styles.hero}>
        <TripCompleteCard
          lastTrip={lastTrip}
          streakDays={streakDays}
          route={routes?.find(({ id }) => id === lastTrip?.routeId)}
        />
      </PopIn>
      <View style={styles.stats}>
        <StatTile value={peopleHelped} label={t('impact.peopleHelped')} />
        <StatTile value={tripsShared} label={t('impact.tripsShared')} />
        <StatTile value={streakDays} label={t('impact.dayStreak')} />
      </View>
      <WeekCard days={weekOf(now, sharedDates)} />
      <Text accessibilityRole="header" style={[typeFor(type.item, badgesTitle), styles.badges]}>
        {badgesTitle}
      </Text>
      <BadgeGrid earned={badges} fresh={finished ? lastTrip?.newBadges : undefined} />
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  ink: { color: colors.ink },
  soft: { color: colors.soft },
  content: { paddingHorizontal: space[4], paddingBottom: 19 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  hero: { marginTop: space[5] },
  stats: { flexDirection: 'row', gap: 10, marginVertical: 14 },
  badges: { marginTop: 14, marginBottom: 11, color: colors.ink },
  conductor: { marginTop: 14 },
  back: { minHeight: 50, marginTop: 14 },
  failed: { paddingTop: 48 },
});
