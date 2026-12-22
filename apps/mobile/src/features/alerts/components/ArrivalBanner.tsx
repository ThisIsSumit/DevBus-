import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { PinMark } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { typeFor } from '@/theme/hindi';
import { springs } from '@/theme/motion';
import { colors, radii, space, type } from '@/theme/tokens';

export const BANNER_HEIGHT = 62;

/** Drops in from above the screen, like a notification. */
export function ArrivalBanner({ top, message }: { top: number; message: string }) {
  const { t } = useTranslation();
  const hidden = -(top + BANNER_HEIGHT);
  const offset = useSharedValue(hidden);

  useEffect(() => {
    offset.set(withSpring(0, springs.sheet));
  }, [offset]);

  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ translateY: offset.get() }] }));
  const now = t('arrival.now');

  return (
    <Animated.View
      accessible
      accessibilityRole="alert"
      style={[styles.banner, { top }, animatedStyle]}
    >
      <View style={styles.tile}>
        <PinMark width={18} />
      </View>
      <View style={styles.text}>
        <Text style={styles.name}>
          DevBus<Text style={[typeFor(type.stopTime, now), styles.now]}> · {now}</Text>
        </Text>
        <Text numberOfLines={2} style={[typeFor(type.stopTime, message), styles.message]}>
          {message}
        </Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  banner: {
    position: 'absolute',
    left: space[3],
    right: space[3],
    minHeight: BANNER_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingVertical: space[2],
    paddingHorizontal: 14,
    borderRadius: radii.banner,
    backgroundColor: colors.surface,
  },
  tile: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 11,
    backgroundColor: colors.pine,
  },
  text: { flex: 1 },
  name: { ...type.link, color: colors.ink },
  now: { color: colors.muted },
  message: { color: colors.ink },
});
