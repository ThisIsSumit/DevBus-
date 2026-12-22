import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FadeRise } from '@/components/motion';
import { typeFor } from '@/theme/hindi';
import { colors, radii, space, type } from '@/theme/tokens';

import type { IconName } from './Icon';
import { IconTile, type IconTileTone } from './IconTile';
import { Text } from './Text';

type ToastProps = {
  visible: boolean;
  /** Keep this stable (useCallback): a new function restarts the timer. */
  onHide: () => void;
  title: string;
  message?: string;
  icon: IconName;
  iconTone?: IconTileTone;
  /** Milliseconds on screen. */
  duration?: number;
};

/** Sits below the status bar, over everything in its parent. */
export function Toast({ visible, ...toast }: ToastProps) {
  return visible ? <VisibleToast {...toast} /> : null;
}

function VisibleToast({
  onHide,
  title,
  message,
  icon,
  iconTone = 'mint',
  duration = 4000,
}: Omit<ToastProps, 'visible'>) {
  const insets = useSafeAreaInsets();

  useEffect(() => {
    const timer = setTimeout(onHide, duration);
    return () => clearTimeout(timer);
  }, [duration, onHide]);

  return (
    <View style={[styles.layer, { top: insets.top + space[3] }]}>
      <FadeRise>
        <View
          accessible
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={styles.toast}
        >
          <IconTile icon={icon} tone={iconTone} size={32} radius={10} />
          <View style={styles.text}>
            <Text style={[typeFor(type.link, title), styles.title]}>{title}</Text>
            {message ? (
              <Text style={[typeFor(type.stopTime, message), styles.message]}>{message}</Text>
            ) : null}
          </View>
        </View>
      </FadeRise>
    </View>
  );
}

const styles = StyleSheet.create({
  layer: {
    position: 'absolute',
    left: space[3],
    right: space[3],
    alignItems: 'center',
    pointerEvents: 'box-none',
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingLeft: 10,
    paddingRight: 14,
    borderRadius: radii.card,
    backgroundColor: colors.ink,
  },
  text: { flexShrink: 1 },
  title: { color: colors.surface },
  message: { color: colors.onInkMuted },
});
