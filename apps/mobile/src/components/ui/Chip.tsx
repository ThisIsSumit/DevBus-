import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AnimatedPressable, PulseRing, usePressScale } from '@/components/motion';
import { haptics } from '@/lib/haptics';
import { typeFor } from '@/theme/hindi';
import { colors, minTouchTarget, radii, space, type } from '@/theme/tokens';

import { Text } from './Text';

const FILTER_HEIGHT = 36;
const MEDIUM_HEIGHT = 38;
const DOT = 6;

type FilterChipProps = {
  label: string;
  /** Given, the chip is one choice of a radiogroup. Left out, it is a plain button. */
  selected?: boolean;
  /** md is the larger chip of recent searches. */
  size?: 'sm' | 'md';
  onPress: () => void;
};

export function FilterChip({ label, selected, size = 'sm', onPress }: FilterChipProps) {
  const press = usePressScale();
  const medium = size === 'md';
  const choice = selected !== undefined;
  return (
    <AnimatedPressable
      accessibilityRole={choice ? 'radio' : 'button'}
      accessibilityState={choice ? { checked: selected } : undefined}
      hitSlop={(minTouchTarget - (medium ? MEDIUM_HEIGHT : FILTER_HEIGHT)) / 2}
      onPress={() => {
        // A choice among several, like a tab.
        if (choice && !selected) haptics.selection();
        onPress();
      }}
      {...press.handlers}
      style={[
        styles.filter,
        medium && styles.filterMedium,
        selected && styles.filterSelected,
        press.style,
      ]}
    >
      <Text
        style={[
          typeFor(medium ? type.chipMedium : type.link, label),
          selected ? styles.filterLabelSelected : styles.filterLabel,
        ]}
      >
        {label}
      </Text>
    </AnimatedPressable>
  );
}

type LiveBadgeProps = {
  /** Number of live buses. */
  count: number;
  /** The Routes list shows the badge without its dot. */
  dot?: boolean;
};

export function LiveBadge({ count, dot = true }: LiveBadgeProps) {
  const { t } = useTranslation();
  const label = t('badge.live', { n: count });
  return (
    <View
      accessible
      accessibilityLabel={count === 1 ? t('badge.oneLiveBus') : t('badge.liveBuses', { n: count })}
      style={[styles.badge, styles.live]}
    >
      {dot ? (
        <PulseRing color={colors.liveDot} size={DOT}>
          <View style={styles.dot} />
        </PulseRing>
      ) : null}
      <Text style={[typeFor(type.badge, label), styles.liveColor]}>{label}</Text>
    </View>
  );
}

/** For a bus shared by one rider, e.g. label "LIVE · ~18 min". */
export function LowConfidenceBadge({ label }: { label: string }) {
  const { t } = useTranslation();
  return (
    <View
      accessible
      accessibilityLabel={t('badge.lowConfidence', { label })}
      style={[styles.badge, styles.low]}
    >
      <Text style={[typeFor(type.badge, label), styles.liveColor]}>{label}</Text>
    </View>
  );
}

/** "scheduled", or "09:50 scheduled" when given a time. */
export function ScheduledBadge({ time }: { time?: string }) {
  const { t } = useTranslation();
  const label = time ? t('badge.scheduledAt', { clock: time }) : t('badge.scheduled');
  return (
    <View style={[styles.badge, styles.scheduled]}>
      <Text style={[typeFor(type.count, label), styles.scheduledLabel]}>{label}</Text>
    </View>
  );
}

const statuses = {
  onTime: { background: colors.mint, color: colors.pineDark, smallColor: colors.pine },
  late: { background: colors.lateTint, color: colors.signalText },
  done: { background: colors.mint, color: colors.pineDark },
  next: { background: colors.neutral, color: colors.soft },
  live: { background: colors.sand, color: colors.liveText, smallType: type.badge },
  notShared: { background: colors.neutral, color: colors.soft },
} as const;

type StatusPillProps = {
  status: keyof typeof statuses;
  /** md is the taller pill used beside "2 riders sharing". */
  size?: 'sm' | 'md';
};

export function StatusPill({ status, size = 'sm' }: StatusPillProps) {
  const { t } = useTranslation();
  const { background, color, ...tone } = statuses[status];
  const small = 'smallType' in tone ? tone.smallType : type.count;
  const label = t(`status.${status}`);
  return (
    <View style={[styles.badge, size === 'md' && styles.medium, { backgroundColor: background }]}>
      <Text
        style={[
          typeFor(size === 'md' ? type.chip : small, label),
          { color: size === 'sm' && 'smallColor' in tone ? tone.smallColor : color },
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

const tones = {
  /** Who is sharing a live bus. */
  live: { backgroundColor: colors.sand, color: colors.liveText },
  good: { backgroundColor: colors.mint, color: colors.pineDark },
  plain: {
    minHeight: 32,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    color: colors.ink,
  },
  /** Something wrong with the bus that riders reported, like a breakdown: the colours of "Late". */
  alert: { backgroundColor: colors.lateTint, color: colors.signalText },
  /** Low confidence: dashed, like its bus on the map. */
  uncertain: {
    minHeight: 32,
    borderWidth: 1,
    borderStyle: 'dashed',
    backgroundColor: colors.surface,
    borderColor: colors.liveBorder,
    color: colors.liveText,
  },
} as const;

/** A fact about a bus. It cannot be pressed. */
export function InfoChip({ label, tone }: { label: string; tone: keyof typeof tones }) {
  const { color, ...box } = tones[tone];
  return (
    <View style={[styles.info, box]}>
      <Text style={[typeFor(type.fact, label), { color }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  filter: {
    minHeight: FILTER_HEIGHT,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  filterMedium: { minHeight: MEDIUM_HEIGHT },
  filterSelected: { paddingHorizontal: 13, backgroundColor: colors.ink, borderColor: colors.ink },
  filterLabel: { color: colors.ink },
  filterLabelSelected: { color: colors.surface },
  badge: {
    minHeight: 25,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 9,
    borderRadius: radii.pill,
  },
  medium: { minHeight: 30, paddingHorizontal: 10 },
  info: {
    minHeight: 30,
    justifyContent: 'center',
    paddingHorizontal: 10,
    borderRadius: radii.pill,
  },
  live: { backgroundColor: colors.sand },
  dot: { width: DOT, height: DOT, borderRadius: radii.pill, backgroundColor: colors.liveDot },
  liveColor: { color: colors.liveText },
  low: {
    paddingHorizontal: space[2],
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.liveBorder,
    backgroundColor: colors.surface,
  },
  scheduled: { backgroundColor: colors.neutral },
  scheduledLabel: { color: colors.soft },
});
