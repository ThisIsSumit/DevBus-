import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { Icon } from '@/components/ui';
import { typeFor } from '@/theme/hindi';
import { springs } from '@/theme/motion';
import { colors, space, type } from '@/theme/tokens';
import { Text } from '@/components/ui/Text';

/** Screens move down by this while it shows, so it covers nothing of theirs. */
export const OFFLINE_BANNER_HEIGHT = 36;

type OfflineBannerProps = {
  visible: boolean;
  /** Below the status bar. */
  top: number;
};

/** Slides down from under the status bar while the phone cannot reach DevBus, and back up after. */
export function OfflineBanner({ visible, top }: OfflineBannerProps) {
  const { t } = useTranslation();
  const offset = useSharedValue(visible ? 0 : -OFFLINE_BANNER_HEIGHT);
  useEffect(() => {
    // With Reduce Motion on, the spring ends at once.
    offset.set(withSpring(visible ? 0 : -OFFLINE_BANNER_HEIGHT, springs.sheet));
  }, [offset, visible]);
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: offset.get() }] }));

  const label = t('offline.banner');
  useEffect(() => {
    if (visible) AccessibilityInfo.announceForAccessibility(label);
  }, [label, visible]);

  return (
    <View
      pointerEvents="none"
      importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
      style={[styles.clip, { top }]}
    >
      <Animated.View
        accessible
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        accessibilityElementsHidden={!visible}
        style={[styles.banner, slide]}
      >
        <Icon name="signalOff" size={16} color={colors.paper} />
        <Text
          numberOfLines={1}
          // One line in a strip of fixed height: at the largest font size it shrinks a little to fit.
          adjustsFontSizeToFit
          minimumFontScale={0.85}
          style={[typeFor(type.buttonSmall, label), styles.label]}
        >
          {label}
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  clip: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: OFFLINE_BANNER_HEIGHT,
    overflow: 'hidden',
  },
  banner: {
    height: OFFLINE_BANNER_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[2],
    paddingHorizontal: space[4],
    backgroundColor: colors.ink,
  },
  label: { flexShrink: 1, color: colors.paper },
});
