import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';

import { AnimatedPressable, usePressScale } from '@/components/motion';
import { Button, Icon } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { typeFor } from '@/theme/hindi';
import { colors, minTouchTarget, space, type } from '@/theme/tokens';

import type { NearMe } from '../hooks/useNearMe';

type NearMeButtonProps = { status: NearMe['status']; onPress: () => void };

export function NearMeButton({ status, onPress }: NearMeButtonProps) {
  const { t } = useTranslation();
  const press = usePressScale();
  const finding = status === 'finding';
  const label = t(finding ? 'search.finding' : 'search.nearMe');
  const problem =
    status === 'off'
      ? t('search.locationOff')
      : status === 'failed'
        ? t('search.notFound')
        : undefined;

  return (
    <View style={styles.block}>
      <AnimatedPressable
        accessibilityRole="button"
        accessibilityState={{ busy: finding, disabled: finding }}
        disabled={finding}
        onPress={onPress}
        {...press.handlers}
        style={[styles.button, press.style]}
      >
        <Icon name="locate" color={colors.sky} size={22} />
        <Text style={[typeFor(type.item, label), styles.label]}>{label}</Text>
      </AnimatedPressable>
      {problem ? (
        <View style={styles.problem}>
          <Text
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            style={[typeFor(type.subtitle, problem), styles.problemText]}
          >
            {problem}
          </Text>
          {status === 'off' ? (
            <Button
              label={t('search.openSettings')}
              variant="secondary"
              size={44}
              onPress={() => void Linking.openSettings()}
              style={styles.settings}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { paddingHorizontal: 3, marginBottom: -6 },
  button: {
    alignSelf: 'flex-start',
    minHeight: minTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11.5,
  },
  label: { color: colors.skyText },
  problem: { gap: space[3], paddingBottom: space[4] },
  problemText: { color: colors.soft },
  settings: { alignSelf: 'flex-start' },
});
