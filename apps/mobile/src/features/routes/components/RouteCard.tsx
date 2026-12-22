import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { AnimatedPressable, usePressScale } from '@/components/motion';
import { LiveBadge, RouteName, ScheduledBadge } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { usualNote } from '@/features/tracking/usual';
import { useLanguage } from '@/i18n';
import { formatClock, indiaDate, minutesUntil } from '@/lib/time';
import { typeFor } from '@/theme/hindi';
import { colors, minTouchTarget, radii, type } from '@/theme/tokens';

import type { RouteSummary } from '../summary';

import { MiniRoute } from './MiniRoute';
import { StarButton } from './StarButton';

type RouteCardProps = {
  summary: RouteSummary;
  now: number;
  saved: boolean;
  onToggleSaved: () => void;
  onPress: () => void;
};

export function RouteCard({ summary, now, saved, onToggleSaved, onPress }: RouteCardProps) {
  const { t } = useTranslation();
  const language = useLanguage();
  const press = usePressScale();
  const { route, live, bus } = summary;
  const name = language === 'hi' ? route.nameHi : route.nameEn;
  const next = useNextText(summary, now);
  const badge =
    live === 0
      ? t('badge.scheduled')
      : live === 1
        ? t('badge.oneLiveBus')
        : t('badge.liveBuses', { n: live });

  return (
    // The star is beside the card's own button, not in it, so that screen readers reach both.
    <Animated.View style={press.style}>
      <AnimatedPressable
        accessibilityRole="button"
        accessibilityLabel={`${name}. ${badge}. ${next}`}
        accessibilityHint={t('routes.openMap')}
        onPress={onPress}
        {...press.handlers}
        style={styles.card}
      >
        <View style={styles.top}>
          <RouteName route={route} />
          {live > 0 ? <LiveBadge count={live} dot={false} /> : <ScheduledBadge />}
        </View>
        <MiniRoute key={bus?.tripId} place={bus?.place} />
        <Text style={[typeFor(type.meta, next), styles.next]}>{next}</Text>
      </AnimatedPressable>
      <View style={styles.star}>
        <StarButton routeName={name} saved={saved} onToggle={onToggleSaved} />
      </View>
    </Animated.View>
  );
}

/**
 * "Next at your stop in 7 min", "Next departure 09:50" or "No one sharing · scheduled 10:20",
 * with " · usually 6 min late" after a time of the timetable when that is so.
 */
function useNextText({ live, next }: RouteSummary, now: number) {
  const { t } = useTranslation();
  if (!next) return t('home.none');
  if (next.kind === 'live') {
    const minutes = minutesUntil(next.time, now);
    return t('routes.nextLive', { minutes: next.lowConfidence ? `~${minutes}` : minutes });
  }
  // With a usual delay the timetable's own time is told, and how late it usually is.
  const usual = usualNote(t, next.usualDelayS);
  const time = usual ? next.timetableTime : next.time;
  const today = indiaDate(time) === indiaDate(now);
  const clock = today ? formatClock(time) : t('search.tomorrow', { clock: formatClock(time) });
  const text =
    live === 0
      ? t('routes.nobody', { clock })
      : t(next.atStart ? 'routes.nextDeparture' : 'routes.nextScheduled', { clock });
  return usual ? `${text} · ${usual}` : text;
}

/** Room on the right for the star. */
const STAR_COLUMN = 56;

const styles = StyleSheet.create({
  card: {
    minHeight: 104,
    paddingLeft: 16,
    paddingRight: STAR_COLUMN,
    paddingTop: 14,
    paddingBottom: 13,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.banner,
    backgroundColor: colors.surface,
  },
  top: {
    minHeight: 25,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 12,
  },
  next: { marginTop: 10, color: colors.muted },
  star: {
    position: 'absolute',
    right: 5,
    top: 0,
    bottom: 2,
    width: minTouchTarget,
    justifyContent: 'center',
  },
});
