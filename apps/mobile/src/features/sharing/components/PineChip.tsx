import { StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { typeFor } from '@/theme/hindi';
import { colors, radii, space, type } from '@/theme/tokens';

type PineChipProps = { icon: IconName; iconColor?: string; label: string };

/** How sharing is going. It cannot be pressed. */
export function PineChip({ icon, iconColor = colors.surface, label }: PineChipProps) {
  return (
    <View style={styles.chip}>
      <Icon name={icon} size={16} color={iconColor} />
      <Text style={[typeFor(type.fact, label), styles.label]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: 32,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space[1],
    paddingHorizontal: space[3],
    borderRadius: radii.pill,
    backgroundColor: colors.pineDark,
  },
  label: { flexShrink: 1, color: colors.surface },
});
