import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { IconButton } from '@/components/ui';
import { colors, space } from '@/theme/tokens';

const SIZE = 48;
const GAP = 12;
const FADE = 80;

type RecenterButtonProps = {
  /** Distance from the top of the screen to the sheet. */
  sheetPosition: SharedValue<number>;
  /** Where the sheet rests at its lower snap point. */
  restingPosition: number;
  onPress: () => void;
};

/** Rides on top of the sheet, and fades out when the sheet is pulled up over the map. */
export function RecenterButton({ sheetPosition, restingPosition, onPress }: RecenterButtonProps) {
  const { t } = useTranslation();

  const style = useAnimatedStyle(() => {
    const top = sheetPosition.get();
    const opacity = interpolate(
      top,
      [restingPosition - FADE, restingPosition - FADE / 4],
      [0, 1],
      'clamp',
    );
    return {
      opacity,
      pointerEvents: opacity === 0 ? 'none' : 'auto',
      transform: [{ translateY: top - SIZE - GAP }],
    };
  });

  return (
    <Animated.View style={[styles.button, style]}>
      <IconButton
        icon="locate"
        variant="outlined"
        size={SIZE}
        color={colors.sky}
        accessibilityLabel={t('home.recenter')}
        onPress={onPress}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  button: { position: 'absolute', top: 0, right: space[4] },
});
