import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AnimatedPressable, usePressScale } from '@/components/motion';
import { Icon, IconTile } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { typeFor } from '@/theme/hindi';
import { colors, radii, space, type } from '@/theme/tokens';

export function ConductorRow({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  const press = usePressScale();
  const title = t('impact.conductor');
  const detail = t('impact.conductorDetail');
  return (
    <AnimatedPressable
      accessibilityRole="button"
      onPress={onPress}
      {...press.handlers}
      style={[styles.row, press.style]}
    >
      <IconTile icon="bus" tone="sand" size={40} iconSize={20} />
      <View style={styles.text}>
        <Text style={[typeFor(type.alert, title), styles.title]}>{title}</Text>
        <Text style={[typeFor(type.meta, detail), styles.detail]}>{detail}</Text>
      </View>
      <Icon name="chevronRight" size={20} color={colors.muted} />
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 66,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  text: { flex: 1 },
  title: { color: colors.ink },
  detail: { color: colors.muted },
});
