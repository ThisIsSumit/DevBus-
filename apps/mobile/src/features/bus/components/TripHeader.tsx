import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { PulseRing } from '@/components/motion';
import { IconButton } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { minutesSilent } from '@/features/tracking/silence';
import { useNow } from '@/hooks/useNow';
import { typeFor } from '@/theme/hindi';
import { colors, minTouchTarget, radii, space, type } from '@/theme/tokens';

const DOT = 7;
const SECOND = 1000;

type TripHeaderProps = {
  top: number;
  onBack: () => void;
  onShare?: () => void;
  /** The "updated 3 s ago" chip. */
  children?: ReactNode;
};

export function TripHeader({ top, onBack, onShare, children }: TripHeaderProps) {
  const { t } = useTranslation();
  return (
    <View style={[styles.header, { top }]}>
      <IconButton
        icon="back"
        variant="surface"
        accessibilityLabel={t('bus.back')}
        onPress={onBack}
      />
      {children}
      {onShare ? (
        <IconButton
          icon="share"
          variant="surface"
          accessibilityLabel={t('bus.share')}
          onPress={onShare}
        />
      ) : (
        <View style={styles.space} />
      )}
    </View>
  );
}

export function UpdatedChip({ updatedAt }: { updatedAt: string }) {
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();
  const now = useNow(reduceMotion ? 5 * SECOND : SECOND);
  // The phone's clock can be behind the server's.
  const age = Math.max(0, Math.floor((now - Date.parse(updatedAt)) / SECOND));
  const silent = minutesSilent(updatedAt, now);
  const live = silent === 0;
  const label = live ? t('bus.updated', { n: age }) : t('bus.stale', { n: silent });

  return (
    <View style={styles.chip}>
      {live ? (
        <PulseRing color={colors.liveDot} size={DOT}>
          <View style={styles.dot} />
        </PulseRing>
      ) : (
        <View style={[styles.dot, styles.dotStale]} />
      )}
      <Text numberOfLines={1} style={[typeFor(type.fact, label), styles.label]}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    position: 'absolute',
    left: space[3],
    right: space[3],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
    pointerEvents: 'box-none',
  },
  space: { width: minTouchTarget },
  chip: {
    flexShrink: 1,
    minHeight: 32,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: space[3],
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
  },
  dot: { width: DOT, height: DOT, borderRadius: radii.pill, backgroundColor: colors.liveDot },
  dotStale: { backgroundColor: colors.control },
  label: { flexShrink: 1, color: colors.ink },
});
