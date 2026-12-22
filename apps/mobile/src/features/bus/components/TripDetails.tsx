import type { LiveBus, Route } from '@devbus/shared';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import {
  InfoChip,
  RouteTimeline,
  StatusPill,
  type BottomSheetHandle,
  type TimelineStop,
} from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { SetAlertSheet } from '@/features/alerts/components/SetAlertSheet';
import { useHeadingText } from '@/features/map/hooks/useHeadingText';
import { reportBadges } from '@/features/report/badges';
import { headingAt } from '@/features/tracking/arrivals';
import { useLanguage } from '@/i18n';
import { formatClock } from '@/lib/time';
import { typeFor } from '@/theme/hindi';
import { colors, space, type } from '@/theme/tokens';

import { confidenceLevel, type Destination, type StopOnTrip } from '../trip';

import { AlertCard } from './AlertCard';
import { Countdown } from './Countdown';

const confidenceTones = { high: 'good', low: 'uncertain' } as const;

type TripDetailsProps = {
  bus: LiveBus;
  route: Route;
  stops: StopOnTrip[];
  destination: Destination;
  yourStopId: string;
};

export function TripDetails({ bus, route, stops, destination, yourStopId }: TripDetailsProps) {
  const { t } = useTranslation();
  const alertSheet = useRef<BottomSheetHandle>(null);
  const headingText = useHeadingText();
  const language = useLanguage();
  const { tripId, sharers, speed } = bus.position;
  const outbound = bus.direction === 'outbound';
  const from = t('home.from', { town: (outbound ? route.start : route.end)[language] });
  const to = (outbound ? route.end : route.start)[language];
  const nameOf = ({ stop }: StopOnTrip) => (language === 'hi' ? stop.nameHi : stop.nameEn);

  const level = confidenceLevel(bus);
  const confidence = t(`bus.confidence.${level}`);
  const kmh = Math.round(speed * 3.6);
  const moreAlerts = t('bus.moreAlerts');

  const row = (item: StopOnTrip): TimelineStop => ({
    id: item.stop.id,
    name: nameOf(item),
    state: item.stop.id === yourStopId ? 'yourStop' : item.passed ? 'passed' : 'next',
    detail: item.time ? formatClock(item.time) : '',
  });

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.titleRow}>
        <Text accessibilityRole="header" style={[typeFor(type.trip, to), styles.title]}>
          {from} <Text style={styles.arrow}>→</Text> {to}
        </Text>
        <StatusPill status={bus.status === 'delayed' ? 'late' : 'onTime'} />
      </View>

      {destination.time ? (
        <View style={styles.countdown}>
          <Countdown
            label={t(`bus.${destination.reason}`)}
            stopName={nameOf(destination)}
            time={destination.time}
            confidence={confidence}
            approximate={level === 'low'}
          />
        </View>
      ) : null}

      <View style={styles.chips}>
        <InfoChip
          tone="live"
          label={sharers === 1 ? t('bus.oneSharing') : t('bus.sharing', { n: sharers })}
        />
        <InfoChip tone={confidenceTones[level]} label={confidence} />
        {bus.fullness === 'seatsFree' ? (
          <InfoChip tone="plain" label={t('bus.fullness.seatsFree')} />
        ) : null}
        {reportBadges(t, bus).map(({ kind, label }) => (
          <InfoChip key={kind} tone={kind === 'breakdown' ? 'alert' : 'plain'} label={label} />
        ))}
      </View>

      {destination.reason === 'arrives' && destination.time ? (
        <View style={styles.alert}>
          <AlertCard
            tripId={tripId}
            routeId={route.id}
            stopId={yourStopId}
            time={destination.time}
          />
          <Pressable
            accessibilityRole="button"
            hitSlop={{ top: 12, bottom: 14, right: space[5] }}
            onPress={() => alertSheet.current?.open()}
            style={({ pressed }) => [styles.more, pressed && styles.pressed]}
          >
            <Text style={[typeFor(type.link, moreAlerts), styles.moreText]}>{moreAlerts} →</Text>
          </Pressable>
          <SetAlertSheet
            ref={alertSheet}
            tripId={tripId}
            routeId={route.id}
            stopId={yourStopId}
            stopName={nameOf(destination)}
            busTitle={headingText(headingAt(route, bus.direction, yourStopId))}
            time={destination.time}
          />
        </View>
      ) : null}

      <View style={styles.timeline}>
        <RouteTimeline
          stops={[
            ...stops.filter(({ passed }) => passed).map(row),
            {
              id: 'bus',
              name: t('bus.here'),
              state: 'current',
              detail: kmh > 0 ? t('bus.speed', { n: kmh }) : t('bus.stopped'),
            },
            ...stops.filter(({ passed }) => !passed).map(row),
          ]}
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: space[5], paddingHorizontal: space[5], paddingBottom: space[4] },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  title: { flex: 1, color: colors.ink },
  arrow: { color: colors.muted },
  countdown: { marginTop: 14 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2], marginTop: space[3] },
  alert: { marginTop: 14 },
  more: { alignSelf: 'flex-start', marginTop: space[2] },
  moreText: { color: colors.pine },
  pressed: { opacity: 0.6 },
  timeline: { marginTop: 14 },
});
