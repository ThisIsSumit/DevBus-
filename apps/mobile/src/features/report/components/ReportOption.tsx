import { Pressable, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Icon, useOptionCard, type IconName } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { typeFor } from '@/theme/hindi';
import { colors, radii, space, type } from '@/theme/tokens';

type OptionProps = { label: string; selected: boolean; onSelect: () => void };

/** What is wrong with the bus. */
export function ReportOption({
  icon,
  label,
  selected,
  onSelect,
}: OptionProps & { icon: IconName }) {
  const { style, select } = useOptionCard(selected, onSelect);
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={label}
      onPress={select}
      style={styles.half}
    >
      <Animated.View style={[styles.card, style]}>
        <View style={[styles.tile, selected && styles.tileSelected]}>
          <Icon name={icon} size={20} color={selected ? colors.surface : colors.ink} />
        </View>
        <Text style={[typeFor(type.alert, label), styles.label]}>{label}</Text>
      </Animated.View>
    </Pressable>
  );
}

/** How full it is. */
export function FullnessOption({ label, selected, onSelect }: OptionProps) {
  const { style, select } = useOptionCard(selected, onSelect);
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={label}
      hitSlop={1}
      onPress={select}
      style={styles.third}
    >
      <Animated.View style={[styles.chip, style]}>
        <Text style={[typeFor(type.subtitleStrong, label), styles.chipLabel]}>{label}</Text>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Two to a row at any width.
  half: { flexBasis: '45%', flexGrow: 1 },
  card: {
    flex: 1,
    minHeight: 96,
    gap: space[2],
    padding: 14,
    borderWidth: 2,
    borderRadius: radii.banner,
  },
  tile: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: colors.iconWell,
  },
  tileSelected: { backgroundColor: colors.pine },
  label: { color: colors.ink },
  third: { flex: 1 },
  chip: {
    flex: 1,
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 14,
  },
  chipLabel: { color: colors.ink, textAlign: 'center' },
});
