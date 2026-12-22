import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/Text';
import { typeFor } from '@/theme/hindi';
import { colors, radii, type } from '@/theme/tokens';

type DutyTileProps = {
  /** The number, in `dutyNumber` style. */
  children: ReactNode;
  label: string;
  accessibilityLabel: string;
};

export function DutyTile({ children, label, accessibilityLabel }: DutyTileProps) {
  return (
    <View accessible accessibilityLabel={accessibilityLabel} style={styles.tile}>
      {children}
      <Text style={[typeFor(type.statStrong, label), styles.label]}>{label}</Text>
    </View>
  );
}

export const dutyNumber = { ...type.title, letterSpacing: 0, color: colors.ink };

const styles = StyleSheet.create({
  tile: {
    flex: 1,
    minHeight: 95,
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  label: { color: colors.muted },
});
