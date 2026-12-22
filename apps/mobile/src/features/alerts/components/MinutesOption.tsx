import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';

import { useOptionCard } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { typeFor } from '@/theme/hindi';
import { colors, radii, type } from '@/theme/tokens';

type MinutesOptionProps = { minutes: number; selected: boolean; onSelect: () => void };

export function MinutesOption({ minutes, selected, onSelect }: MinutesOptionProps) {
  const { t } = useTranslation();
  const { style, select } = useOptionCard(selected, onSelect);
  const unit = t('setAlert.away');
  const color = selected ? colors.pineDark : colors.ink;

  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={`${minutes} ${unit}`}
      onPress={select}
      style={styles.option}
    >
      <Animated.View style={[styles.card, style]}>
        <Text style={[styles.minutes, { color }]}>{minutes}</Text>
        <Text style={[typeFor(type.count, unit), styles.unit, { color }]}>{unit}</Text>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  option: { flex: 1 },
  card: {
    flex: 1,
    minHeight: 76,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderRadius: radii.card,
  },
  minutes: { ...type.option },
  unit: { textAlign: 'center' },
});
