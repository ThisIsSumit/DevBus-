import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { PopIn, Shake } from '@/components/motion';
import { Text, TextInput } from '@/components/ui/Text';
import { durations, timings } from '@/theme/motion';
import { colors, radii, type } from '@/theme/tokens';

import { CODE_LENGTH, nextCode } from '../otpCode';

type CodeBoxesProps = {
  code: string;
  onChange: (code: string) => void;
  onSubmit: () => void;
  /** The last code was wrong: signal borders. */
  invalid: boolean;
  /** Goes up by one on every wrong code. */
  shakes: number;
  length?: number;
  /** A PIN: shows dots, in larger boxes that keep together on the left. */
  masked?: boolean;
  accessibilityLabel?: string;
};

/** One invisible input lies over all the boxes, so paste and SMS autofill work as usual. */
export function CodeBoxes({
  code,
  onChange,
  onSubmit,
  invalid,
  shakes,
  length = CODE_LENGTH,
  masked = false,
  accessibilityLabel = `${length}-digit code`,
}: CodeBoxesProps) {
  const [focused, setFocused] = useState(false);

  return (
    <Shake trigger={shakes}>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        aria-hidden
        style={[styles.row, masked && styles.rowMasked]}
      >
        {Array.from({ length }, (_, index) => {
          const digit = code[index];
          // In the design of the PIN, an empty box is only marked while typing.
          const active = index === code.length && (focused || !masked);
          return (
            <PopIn key={index} delay={index * durations.stagger}>
              <View
                style={[
                  styles.box,
                  masked ? styles.boxMasked : null,
                  digit ? styles.filled : null,
                  active ? styles.active : null,
                  invalid ? styles.invalid : null,
                ]}
              >
                {digit && masked ? <View style={styles.dot} /> : null}
                {digit && !masked ? <Text style={styles.digit}>{digit}</Text> : null}
                {active && focused ? <Caret /> : null}
              </View>
            </PopIn>
          );
        })}
      </View>
      <TextInput
        autoFocus
        caretHidden
        accessibilityLabel={accessibilityLabel}
        autoComplete={masked ? 'off' : 'one-time-code'}
        textContentType={masked ? 'none' : 'oneTimeCode'}
        secureTextEntry={masked}
        maxLength={masked ? length : undefined}
        keyboardType="number-pad"
        returnKeyType="done"
        selectionColor="transparent"
        value={code}
        onChangeText={(text) => onChange(nextCode(code, text, length))}
        onSubmitEditing={onSubmit}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={styles.input}
      />
    </Shake>
  );
}

function Caret() {
  const reduceMotion = useReducedMotion();
  const opacity = useSharedValue(1);

  useEffect(() => {
    if (reduceMotion) return;
    opacity.set(withRepeat(withTiming(0, timings.blink), -1, true));
    return () => cancelAnimation(opacity);
  }, [opacity, reduceMotion]);

  const style = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  return <Animated.View style={[styles.caret, style]} />;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  box: {
    width: 48,
    height: 58,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.control,
    borderRadius: radii.control,
    backgroundColor: colors.surface,
  },
  rowMasked: { justifyContent: 'flex-start', gap: 12 },
  boxMasked: { width: 58, height: 64 },
  dot: {
    width: 8.4,
    height: 8.4,
    marginTop: 4,
    borderRadius: radii.pill,
    backgroundColor: colors.ink,
  },
  filled: { borderColor: colors.ink },
  active: { borderWidth: 2, borderColor: colors.pine },
  invalid: { borderColor: colors.signal },
  digit: { ...type.title, marginTop: 2, letterSpacing: 0, color: colors.ink },
  caret: { width: 2, height: 26, backgroundColor: colors.pine },
  // Tiny, so a tap anywhere lands after the last digit and typing always continues there.
  input: {
    ...StyleSheet.absoluteFill,
    padding: 0,
    fontSize: 1,
    color: 'transparent',
    backgroundColor: 'transparent',
  },
});
