import { Fragment, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AnimatedPressable, PulseRing, usePressScale } from '@/components/motion';
import { typeFor } from '@/theme/hindi';
import { colors, minTouchTarget, radii, space, type } from '@/theme/tokens';

import type { IconName } from './Icon';
import { IconTile, type IconTileTone } from './IconTile';
import { Text } from './Text';

const DOT = 7;

type ListRowProps = {
  icon: IconName;
  tone?: IconTileTone;
  title: string;
  /** An array when its parts are in different scripts, so that each gets its own font. */
  subtitle?: string | string[];
  /** Shows the pulsing live dot before the subtitle. */
  live?: boolean;
  /** A line under the subtitle, like what riders reported. alert ones are red. */
  notes?: { label: string; alert?: boolean }[];
  /** Badge, EtaText, Switch or similar. */
  right?: ReactNode;
  /** plain: on paper with a line below. card: white card. muted: grey card for scheduled buses. */
  variant?: 'plain' | 'card' | 'muted';
  onPress?: () => void;
};

/**
 * A pressable row is read out as one button, so do not put a Switch in `right` together
 * with onPress: screen readers could not reach it.
 */
export function ListRow({
  icon,
  tone = 'mint',
  title,
  subtitle,
  live = false,
  notes = [],
  right,
  variant = 'plain',
  onPress,
}: ListRowProps) {
  const press = usePressScale();
  const content = (
    <>
      <IconTile icon={icon} tone={tone} />
      <View style={styles.text}>
        <Text style={[typeFor(type.item, title), styles.title]}>{title}</Text>
        {subtitle ? (
          <View style={styles.subtitleRow}>
            {live ? (
              <PulseRing color={colors.liveDot} size={DOT}>
                <View style={styles.dot} />
              </PulseRing>
            ) : null}
            <Subtitle text={subtitle} />
          </View>
        ) : null}
        {notes.length > 0 ? <Notes notes={notes} /> : null}
      </View>
      {right}
    </>
  );

  if (!onPress) return <View style={[styles.row, variants[variant]]}>{content}</View>;
  return (
    <AnimatedPressable
      accessibilityRole="button"
      onPress={onPress}
      {...press.handlers}
      style={[styles.row, variants[variant], press.style]}
    >
      {content}
    </AnimatedPressable>
  );
}

function Subtitle({ text }: { text: string | string[] }) {
  if (typeof text === 'string') {
    return <Text style={[typeFor(type.meta, text), styles.subtitle]}>{text}</Text>;
  }
  return (
    <Text style={[type.meta, styles.subtitle]}>
      {text.map((part, index) => {
        const { fontFamily, letterSpacing } = typeFor(type.meta, part);
        return (
          <Fragment key={index}>
            {index > 0 ? ' · ' : null}
            <Text style={{ fontFamily, letterSpacing }}>{part}</Text>
          </Fragment>
        );
      })}
    </Text>
  );
}

function Notes({ notes }: { notes: NonNullable<ListRowProps['notes']> }) {
  return (
    <Text style={[typeFor(type.meta, notes.map(({ label }) => label).join(' ')), styles.notes]}>
      {notes.map(({ label, alert }, index) => (
        <Fragment key={label}>
          {index > 0 ? ' · ' : null}
          <Text style={alert ? styles.alert : undefined}>{label}</Text>
        </Fragment>
      ))}
    </Text>
  );
}

const variants = StyleSheet.create({
  plain: {
    gap: 14,
    paddingHorizontal: space[1],
    paddingVertical: space[3],
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  card: {
    paddingHorizontal: space[3],
    paddingVertical: 11,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  muted: { padding: space[3], borderRadius: radii.card, backgroundColor: colors.neutral },
});

const styles = StyleSheet.create({
  row: {
    minHeight: minTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  text: { flex: 1, paddingTop: 2.5 },
  title: { color: colors.ink },
  subtitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: DOT, height: DOT, borderRadius: radii.pill, backgroundColor: colors.liveDot },
  subtitle: { flexShrink: 1, color: colors.muted },
  notes: { marginTop: 2, color: colors.soft },
  alert: { color: colors.signalText },
});
