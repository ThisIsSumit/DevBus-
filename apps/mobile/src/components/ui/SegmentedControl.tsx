import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { haptics } from '@/lib/haptics';
import { typeFor } from '@/theme/hindi';
import { springs } from '@/theme/motion';
import { colors, radii, type } from '@/theme/tokens';

import { Text } from './Text';

const HEIGHT = 46;
const INSET = 4;

type SegmentedControlProps<Key extends string> = {
  options: readonly { key: Key; label: string }[];
  value: Key;
  onChange: (key: Key) => void;
};

/** Switches between lists on one screen. The white indicator slides to the chosen one. */
export function SegmentedControl<Key extends string>({
  options,
  value,
  onChange,
}: SegmentedControlProps<Key>) {
  const index = options.findIndex(({ key }) => key === value);
  const [width, setWidth] = useState(0);
  const segment = Math.max(0, width - INSET * 2) / options.length;
  const position = useSharedValue(index);

  useEffect(() => {
    position.set(withSpring(index, springs.sheet));
  }, [index, position]);

  const indicatorStyle = useAnimatedStyle(() => ({
    width: segment,
    transform: [{ translateX: position.get() * segment }],
  }));

  return (
    <View
      accessibilityRole="tablist"
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={styles.group}
    >
      <Animated.View style={[styles.indicator, indicatorStyle]} />
      {options.map(({ key, label }) => (
        <Pressable
          key={key}
          accessibilityRole="tab"
          accessibilityState={{ selected: key === value }}
          onPress={() => {
            if (key === value) return;
            haptics.selection();
            onChange(key);
          }}
          style={styles.option}
        >
          <Text numberOfLines={1} style={[typeFor(type.segment, label), styles.label]}>
            {label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  // Its overflow hides the spring going past the edge.
  group: {
    minHeight: HEIGHT,
    flexDirection: 'row',
    paddingHorizontal: INSET,
    borderRadius: radii.card,
    backgroundColor: colors.well,
    overflow: 'hidden',
  },
  indicator: {
    position: 'absolute',
    left: INSET,
    top: INSET,
    bottom: INSET,
    borderRadius: radii.card - INSET,
    backgroundColor: colors.surface,
  },
  option: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  label: { color: colors.ink },
});
