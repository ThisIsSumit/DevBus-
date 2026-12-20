import type { LiveBus, Route } from '@devbus/shared';
import { Redirect, useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PulseRing } from '@/components/motion';
import { Button } from '@/components/ui';
import { NoTrip } from '@/features/bus/components/NoTrip';
import { useTrip } from '@/features/bus/hooks/useTrip';
import { destinationOf, stopsOnTrip } from '@/features/bus/trip';
import { useLanguage } from '@/i18n';
import { hasConsent } from '@/lib/consent';
import { formatClock } from '@/lib/time';
import { YOUR_STOP_ID } from '@/stores/mapSelection';
import { typeFor } from '@/theme/hindi';
import { colors, radii, space, type } from '@/theme/tokens';

import { PineChip } from '../components/PineChip';
import { Radar } from '../components/Radar';
import { TripProgressCard } from '../components/TripProgressCard';
import { useFinishSharing } from '../hooks/useFinishSharing';
import { useSharingStatus } from '../hooks/useSharingStatus';
import { dropProgress } from '../progress';
import { pauseSharing, startSharing, useShare } from '../sharing';

const DOT = 8;

export function SharingScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { tripId, stop = YOUR_STOP_ID } = useLocalSearchParams<{
    tripId: string;
    /** Where the rider gets off. Without it, or once passed, the last stop. */
    stop?: string;
  }>();
  const trip = useTrip(tripId, useIsFocused());
  const mine = useShare()?.tripId === tripId;

  // Nothing is shared before the rider has agreed to it.
  if (!hasConsent()) {
    return <Redirect href={{ pathname: '/consent', params: { tripId, stop } }} />;
  }
  if (trip.state === 'live') return <Sharing bus={trip.bus} route={trip.route} stopId={stop} />;

  if (trip.state === 'loading' || (trip.state === 'ended' && mine)) {
    const loading = t('bus.loading');
    return (
      <View style={[styles.screen, styles.waiting]}>
        <StatusBar style="light" />
        {/* An ended trip is already on its way to the impact screen. */}
        {trip.state === 'loading' ? (
          <Text
            accessibilityLiveRegion="polite"
            style={[typeFor(type.message, loading), styles.soft]}
          >
            {loading}
          </Text>
        ) : null}
      </View>
    );
  }
  return (
    <View style={{ paddingTop: insets.top + space[10] }}>
      <NoTrip
        reason={trip.state}
        onPress={trip.state === 'failed' ? trip.retry : () => router.dismissTo('/home')}
      />
    </View>
  );
}

type SharingProps = { bus: LiveBus; route: Route; stopId: string };

function Sharing({ bus, route, stopId }: SharingProps) {
  const { t } = useTranslation();
  const language = useLanguage();
  const insets = useSafeAreaInsets();
  const status = useSharingStatus();
  const finish = useFinishSharing();
  const { tripId } = bus.position;

  const last = useShare();
  const share = last?.tripId === tripId ? last : undefined;
  const opened = useRef(false);
  const stops = stopsOnTrip(route, bus);
  const destinationId = destinationOf(stops, stopId)?.stop.id;
  useEffect(() => {
    if (opened.current || !destinationId) return;
    opened.current = true;
    // Coming back to a trip that is still shared goes on with it.
    if (!share || share.ended) startSharing(tripId, destinationId);
  }, [destinationId, share, tripId]);

  const dropStopId = share?.dropStopId ?? destinationId ?? stopId;
  const drop = route.stops.find(({ id }) => id === dropStopId);
  const dropName = (language === 'hi' ? drop?.nameHi : drop?.nameEn) ?? '';
  const outbound = bus.direction === 'outbound';
  const from = (outbound ? route.start : route.end)[language];
  const to = (outbound ? route.end : route.start)[language];
  const { part, left } = dropProgress(route, bus, dropStopId);

  const paused = share?.paused ?? false;
  const live = t(paused ? 'share.paused' : 'share.live');
  const started = share ? t('share.started', { clock: formatClock(share.startedAt) }) : '';
  const title = t(paused ? 'share.pausedTitle' : 'share.title');

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <ScrollView
        alwaysBounceVertical={false}
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 13 }]}
      >
        <View style={styles.header}>
          <View accessible accessibilityLiveRegion="polite" style={styles.live}>
            {paused ? (
              <View style={[styles.dot, styles.dotPaused]} />
            ) : (
              <PulseRing color={colors.saffron} size={DOT}>
                <View style={styles.dot} />
              </PulseRing>
            )}
            <Text style={[typeFor(type.link, live), styles.white]}>{live}</Text>
          </View>
          <Text style={[typeFor(type.label, started), styles.soft]}>{started}</Text>
        </View>

        <View style={styles.radar}>
          <Radar active={!paused} />
        </View>

        <Text accessibilityRole="header" style={[typeFor(type.sharing, title), styles.title]}>
          {title}
        </Text>
        <People waiting={status?.peopleWaiting} paused={paused} />

        <TripProgressCard
          from={from}
          to={dropStopId === stops.at(-1)?.stop.id ? to : dropName}
          stopName={dropName}
          part={part}
          left={left}
        />

        <View style={styles.chips}>
          {status?.batterySaver ? (
            <PineChip icon="battery" label={t('share.batterySaver')} />
          ) : null}
          {status && status.pointsWaiting > 0 ? (
            <PineChip
              icon="signal"
              iconColor={colors.saffron}
              label={t(status.pointsWaiting === 1 ? 'share.weakOne' : 'share.weak', {
                n: status.pointsWaiting,
              })}
            />
          ) : null}
        </View>
      </ScrollView>

      <View style={[styles.buttons, { paddingBottom: Math.max(insets.bottom + space[2], 26) }]}>
        <Button
          label={t(paused ? 'share.resume' : 'share.pause')}
          variant="onPineOutline"
          size={54}
          compactLabel
          onPress={() => pauseSharing(!paused)}
          style={styles.pause}
        />
        <Button
          label={t('share.end')}
          variant="onPine"
          size={54}
          onPress={() => void finish()}
          style={styles.end}
        />
      </View>
    </View>
  );
}

/** "14 people waiting at stops ahead can see it." Empty until the number is known. */
function People({ waiting, paused }: { waiting: number | undefined; paused: boolean }) {
  const { t } = useTranslation();
  const [key, n] = paused
    ? (['share.pausedDetail', 0] as const)
    : waiting === undefined
      ? []
      : waiting === 0
        ? (['share.nobody', 0] as const)
        : ([waiting === 1 ? 'share.oneSees' : 'share.peopleSee', waiting] as const);
  const token = typeFor(type.message, t('share.nobody'));
  return (
    <Text style={[token, styles.people, { minHeight: token.lineHeight }]}>
      {key ? (
        <Trans
          i18nKey={key}
          values={{ n }}
          components={{
            b: <Text style={[typeFor(type.messageStrong, t('share.nobody')), styles.white]} />,
          }}
        />
      ) : null}
    </Text>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.pine },
  waiting: { alignItems: 'center', justifyContent: 'center' },
  white: { color: colors.surface },
  soft: { color: colors.onPineMuted },
  content: { paddingHorizontal: space[5], paddingBottom: space[5] },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  live: {
    minHeight: 34,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    paddingHorizontal: 14,
    borderRadius: radii.pill,
    backgroundColor: colors.pineDark,
  },
  dot: { width: DOT, height: DOT, borderRadius: radii.pill, backgroundColor: colors.saffron },
  dotPaused: { backgroundColor: colors.onPineMuted },
  radar: { marginTop: space[4] },
  title: { marginTop: 7, color: colors.surface, textAlign: 'center' },
  people: { marginTop: 5, marginBottom: 23, color: colors.onPineMuted, textAlign: 'center' },
  chips: { gap: space[2], marginTop: space[3] },
  buttons: {
    flexDirection: 'row',
    gap: 10,
    paddingTop: space[3],
    paddingHorizontal: space[5],
  },
  pause: { minWidth: 112 },
  end: { flex: 1 },
});
