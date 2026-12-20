import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, IconButton } from '@/components/ui';
import { colors, radii, space } from '@/theme/tokens';

const HEIGHT = 54;

type BottomBarProps = { onRide: () => void; onReport: () => void };

export function BottomBar({ onRide, onReport }: BottomBarProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom + space[2], space[6]) }]}>
      <Button
        label={t('bus.onThisBus')}
        iconLeft="bus"
        size={HEIGHT}
        onPress={onRide}
        style={styles.ride}
      />
      <IconButton
        icon="flag"
        variant="outlined"
        size={HEIGHT}
        color={colors.signal}
        accessibilityLabel={t('bus.report')}
        onPress={onReport}
        style={styles.report}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    gap: 10,
    paddingTop: space[3],
    paddingHorizontal: space[5],
    borderTopWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.paper,
  },
  ride: { flex: 1 },
  report: { borderRadius: radii.control },
});
