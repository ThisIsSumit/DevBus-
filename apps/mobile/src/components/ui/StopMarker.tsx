import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { typeFor } from '@/theme/hindi';
import { colors, radii, space, type } from '@/theme/tokens';

import { Text } from './Text';

/** Diameter of the dot, and the gap before its label. */
const DOT = 28;
const GAP = 5;

type StopMarkerProps = {
  label?: string;
  /** sky is your stop. pine is another stop, picked in Search. */
  color?: 'sky' | 'pine';
  /** 28 on Home, 24 on the live bus screen. */
  size?: number;
};

/** The sky "you" dot, with a label such as "You · Bus Stand" to its right. */
export function StopMarker({ label, color = 'sky', size = DOT }: StopMarkerProps) {
  const { t } = useTranslation();
  return (
    <View accessible accessibilityLabel={label ?? t('home.yourStop')} style={styles.marker}>
      <View style={[styles.dot, { width: size, height: size, backgroundColor: colors[color] }]} />
      {label ? <StopLabel label={label} /> : null}
    </View>
  );
}

export function StopLabel({ label }: { label: string }) {
  return (
    <View style={styles.label}>
      <Text numberOfLines={1} style={[typeFor(type.count, label), styles.text]}>
        {label}
      </Text>
    </View>
  );
}

/** From the middle of the dot to the label, for a map that places them separately. */
export const STOP_LABEL_OFFSET = DOT / 2 + GAP;

const styles = StyleSheet.create({
  marker: { flexDirection: 'row', alignItems: 'center', gap: GAP },
  dot: {
    borderWidth: 4,
    borderColor: colors.surface,
    borderRadius: radii.pill,
  },
  label: {
    minHeight: 25,
    justifyContent: 'center',
    paddingHorizontal: space[2],
    borderRadius: radii.label,
    backgroundColor: colors.surface,
  },
  text: { color: colors.ink },
});
