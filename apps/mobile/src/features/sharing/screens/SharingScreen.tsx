import type { LiveBus, Route } from '@devbus/shared';
import { useLowPowerMode } from 'expo-battery';
import { Redirect, useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useEffectEvent, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PulseRing } from '@/components/motion';
import { Button } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { NoTrip } from '@/features/bus/components/NoTrip';
import { useTrip } from '@/features/bus/hooks/useTrip';
import { destinationOf, stopsOnTrip } from '@/features/bus/trip';
import { useRoutes } from '@/features/tracking/hooks/useTransit';
import type { ShareParams } from '@/hooks/useReturnToBus';
import { useLanguage } from '@/i18n';
import { hasConsent } from '@/lib/consent';
import { formatClock } from '@/lib/time';
import { YOUR_STOP_ID } from '@/stores/mapSelection';
import { typeFor } from '@/theme/hindi';
import { colors, radii, space, type } from '@/theme/tokens';

import { PineChip } from '../components/PineChip';
import { Radar } from '../components/Radar';
import { SharingProblem as SharingProblemCard } from '../components/SharingProblem';
import { TripProgressCard } from '../components/TripProgressCard';
import { dropProgress } from '../progress';
import { runningShare, useShare, useShareRoute, useStuckPoints, type Share } from '../share';
import {
  endSharing,
  pauseSharing,
  resumeSharing,
  startSharing,
  type NewShare,
  type SharingProblem,
} from '../sharing';

const DOT = 8;

type Phase = 'joining' | 'sharing' | SharingProblem;

export function SharingScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<ShareParams>();
  const { tripId } = params;
  const trip = usePlannedShare(params, useIsFocused());
  const agreed = hasConsent();
  // Coming back to a trip that is still shared goes on with it.
  const [phase, setPhase] = useState<Phase>(() =>
    runningShare()?.busId === tripId ? 'sharing' : 'joining',
  );
  const share = useShare();
  const route = useShareRoute();

  const { bus } = trip;
  const ready = agreed && phase === 'joining' && trip.state === 'ready';
  const join = useEffectEvent(async (): Promise<Phase> => {
    if (trip.state !== 'ready') return 'notRunning';
    const problem = await startSharing(trip.share).catch(() => 'failed' as const);
    return problem ?? 'sharing';
  });
  useEffect(() => {
    if (ready) void join().then(setPhase);
  }, [ready]);

  // Nothing is shared before the rider has agreed to it.
  if (!agreed) return <Redirect href={{ pathname: '/consent', params }} />;
  if (phase === 'signedOut') return <Redirect href={{ pathname: '/login', params }} />;
  if (phase === 'notAllowed') {
    return <Redirect href={{ pathname: '/consent', params: { ...params, denied: '1' } }} />;
  }

  if (phase === 'sharing' && share && route) {
    return <Sharing share={share} route={route} bus={bus} onProblem={setPhase} />;
  }
  if (phase === 'joining' && (trip.state === 'loading' || trip.state === 'ready')) {
    const message = t(trip.state === 'loading' ? 'bus.loading' : 'share.joining');
    return (
      <View style={[styles.screen, styles.waiting]}>
        <StatusBar style="light" />
        <Text
          accessibilityLiveRegion="polite"
          style={[typeFor(type.message, message), styles.soft]}
        >
          {message}
        </Text>
      </View>
    );
  }

  const leave = () => router.dismissTo('/home');
  return (
    <View style={{ paddingTop: insets.top + space[10] }}>
      {phase === 'joining' || phase === 'sharing' ? (
        <NoTrip
          reason={trip.state === 'failed' ? 'failed' : 'ended'}
          onPress={trip.state === 'failed' ? trip.retry : leave}
        />
      ) : (
        <View style={styles.problem}>
          <SharingProblemCard
            problem={phase}
            // A paused trip is still there to go on with.
            onRetry={() => setPhase(runningShare()?.busId === tripId ? 'sharing' : 'joining')}
            onLeave={leave}
          />
        </View>
      )}
    </View>
  );
}

type PlannedShare = { bus?: LiveBus } & (
  | { state: 'loading' }
  | { state: 'ready'; share: NewShare }
  | { state: 'ended' }
  | { state: 'failed'; retry: () => void }
);

/** What "I'm on this bus" shares: a live bus, or a bus of the timetable that nobody shares yet. */
function usePlannedShare(params: ShareParams, enabled: boolean): PlannedShare {
  const { tripId, stop = YOUR_STOP_ID, departure, route: routeId, direction } = params;
  const planned = departure === '1';
  const live = useTrip(tripId, enabled && !planned);
  const { data: routes } = useRoutes();

  if (planned) {
    const route = routes?.find(({ id }) => id === routeId);
    if (!routes) return { state: 'loading' };
    if (!route || (direction !== 'outbound' && direction !== 'inbound')) return { state: 'ended' };
    // Where its riders get off is not known, so it goes on to the end.
    const last = route.stops.at(direction === 'outbound' ? -1 : 0);
    if (!last) return { state: 'ended' };
    return {
      state: 'ready',
      share: { busId: tripId, scheduledTripId: tripId, route, direction, dropStopId: last.id },
    };
  }

  if (live.state !== 'live') return live;
  const { bus, route } = live;
  const drop = destinationOf(stopsOnTrip(route, bus), stop);
  if (!drop) return { state: 'ended', bus };
  return {
    state: 'ready',
    bus,
    share: {
      busId: tripId,
      tripId,
      scheduledTripId: bus.scheduledTripId,
      route,
      direction: bus.direction,
      dropStopId: drop.stop.id,
    },
  };
}

type SharingProps = {
  share: Share;
  route: Route;
  /** As the others see it. Missing once its trip is over. */
  bus: LiveBus | undefined;
  onProblem: (problem: SharingProblem) => void;
};

function Sharing({ share, route, bus, onProblem }: SharingProps) {
  const { t } = useTranslation();
  const language = useLanguage();
  const insets = useSafeAreaInsets();
  const stuck = useStuckPoints();
  const batterySaver = useLowPowerMode();

  const { direction, dropStopId, progress } = share;
  const outbound = direction === 'outbound';
  const drop = route.stops.find(({ id }) => id === dropStopId);
  const dropName = (language === 'hi' ? drop?.nameHi : drop?.nameEn) ?? '';
  const lastStop = route.stops.at(outbound ? -1 : 0);
  const from = (outbound ? route.start : route.end)[language];
  const to = (outbound ? route.end : route.start)[language];
  // What the others see fills in until this phone's own GPS knows.
  const along = progress.along ?? bus?.position.distanceAlong;
  const { part, left } = dropProgress(route, direction, along, dropStopId);

  const resume = async () => {
    const problem = await resumeSharing();
    if (problem) onProblem(problem);
  };

  const { paused } = share;
  const live = t(paused ? 'share.paused' : 'share.live');
  const started = t('share.started', { clock: formatClock(share.startedAt) });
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
        {/* Phase 5 counts the people who wait at the stops ahead. */}
        <People waiting={undefined} paused={paused} />

        <TripProgressCard
          from={from}
          to={dropStopId === lastStop?.id ? to : dropName}
          stopName={dropName}
          part={part}
          left={left}
        />

        <View style={styles.chips}>
          {batterySaver ? <PineChip icon="battery" label={t('share.batterySaver')} /> : null}
          {stuck > 0 ? (
            <PineChip
              icon="signal"
              iconColor={colors.saffron}
              label={t(stuck === 1 ? 'share.weakOne' : 'share.weak', { n: stuck })}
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
          onPress={() => void (paused ? resume() : pauseSharing())}
          style={styles.pause}
        />
        <Button
          label={t('share.end')}
          variant="onPine"
          size={54}
          onPress={() => void endSharing('rider')}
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
  problem: { paddingTop: space[7] },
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
