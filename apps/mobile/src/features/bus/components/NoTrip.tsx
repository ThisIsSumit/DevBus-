import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { typeFor } from '@/theme/hindi';
import { colors, space, type } from '@/theme/tokens';

type NoTripProps = { reason: 'ended' | 'failed'; onPress: () => void };

/** In place of the details, once there is no bus to show. */
export function NoTrip({ reason, onPress }: NoTripProps) {
  const { t } = useTranslation();
  const title = t(`bus.${reason}`);
  const detail = t(`bus.${reason}Detail`);
  return (
    <View style={styles.block}>
      <Text accessibilityRole="header" style={[typeFor(type.title, title), styles.title]}>
        {title}
      </Text>
      <Text style={[typeFor(type.message, detail), styles.detail]}>{detail}</Text>
      <Button label={t(reason === 'ended' ? 'bus.nextBuses' : 'bus.retry')} onPress={onPress} />
    </View>
  );
}

const styles = StyleSheet.create({
  block: { paddingTop: space[7], paddingHorizontal: space[5] },
  title: { color: colors.ink },
  detail: { marginTop: space[2], marginBottom: space[6], color: colors.soft },
});
