import { StyleSheet, View } from 'react-native';

import { CountUp } from '@/components/motion';
import { Text } from '@/components/ui/Text';
import { typeFor } from '@/theme/hindi';
import { colors, radii, type } from '@/theme/tokens';

export function StatTile({ value, label }: { value: number; label: string }) {
  return (
    <View accessible accessibilityLabel={`${value} ${label}`} style={styles.tile}>
      <CountUp value={value} style={styles.value} />
      <Text style={[typeFor(type.stat, label), styles.label]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    flex: 1,
    minHeight: 74,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  value: { ...type.title, color: colors.ink },
  label: { color: colors.muted },
});
