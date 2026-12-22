import { useEffect, useState } from 'react';
import { StyleSheet, View, type StyleProp, type TextStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { MAX_FONT_SCALE, Text, useTextScale } from '@/components/ui/Text';
import { timings } from '@/theme/motion';

type RollingNumberProps = {
  /** A number, or formatted text such as "06:58" or "~18". Only the digits roll. */
  value: number | string;
  /** Pass a `type` token; needs fontSize and lineHeight. */
  style: StyleProp<TextStyle>;
  /** Equal-width digits. Use for per-second countdowns, so the text does not jitter. */
  tabular?: boolean;
  /** How far it grows with the phone's font size. 1 for a number drawn inside a fixed shape. */
  maxScale?: number;
  /** Read by screen readers instead of the value, e.g. "Arrives in 7 minutes, live". */
  accessibilityLabel?: string;
};

/** Higher values roll up, lower values roll down. With Reduce Motion on, the text just swaps. */
export function RollingNumber({
  value,
  style,
  tabular = false,
  maxScale = MAX_FONT_SCALE,
  accessibilityLabel,
}: RollingNumberProps) {
  const reduceMotion = useReducedMotion();
  const text = String(value);
  const label = accessibilityLabel ?? text;
  const textStyle = [style, tabular && styles.tabular];

  if (reduceMotion) {
    return (
      <Text accessibilityLabel={label} maxFontSizeMultiplier={maxScale} style={textStyle}>
        {text}
      </Text>
    );
  }
  return <RollingText text={text} label={label} style={textStyle} maxScale={maxScale} />;
}

type RollingTextProps = {
  text: string;
  label: string;
  style: StyleProp<TextStyle>;
  maxScale: number;
};

function RollingText({ text, label, style, maxScale }: RollingTextProps) {
  const fontScale = useTextScale(maxScale);
  const [shown, setShown] = useState({ text, direction: 1 });

  // Set during render, so the digits get the new text and its direction together.
  let current = shown;
  if (shown.text !== text) {
    current = { text, direction: digitsOf(text) >= digitsOf(shown.text) ? 1 : -1 };
    setShown(current);
  }

  const flat = StyleSheet.flatten(style) ?? {};
  const fontSize = flat.fontSize ?? 14;
  const height = (flat.lineHeight ?? fontSize * 1.2) * fontScale;
  // Tracking moves to a margin between cells: inside a one-letter Text it would crop the glyph.
  const tracking = (flat.letterSpacing ?? 0) * fontScale;
  const glyphStyle: TextStyle = { ...flat, letterSpacing: 0 };
  const scaleProps = { maxFontSizeMultiplier: maxScale };

  const chars = [...current.text];

  return (
    <View accessible accessibilityLabel={label} style={[styles.row, { height }]}>
      {chars.map((char, index) => {
        // Counted from the right, so units stay units when "10" becomes "9".
        const place = chars.length - index;
        return (
          <View key={place} style={index > 0 && { marginLeft: tracking }}>
            {isDigit(char) ? (
              <RollingDigit
                digit={char}
                direction={current.direction}
                height={height}
                style={glyphStyle}
                maxScale={maxScale}
              />
            ) : (
              <Text {...scaleProps} style={glyphStyle}>
                {char}
              </Text>
            )}
          </View>
        );
      })}
    </View>
  );
}

type RollingDigitProps = {
  digit: string;
  direction: number;
  height: number;
  style: TextStyle;
  maxScale: number;
};

/**
 * Each new digit is placed one line further along an endless strip, and the strip scrolls to
 * it. The old digit stays in view until the scroll starts, so there is no flicker.
 */
function RollingDigit({ digit, direction, height, style, maxScale }: RollingDigitProps) {
  const [strip, setStrip] = useState<Strip>({ digit, line: 0, previous: null });
  const position = useSharedValue(0);

  let current = strip;
  if (strip.digit !== digit) {
    current = {
      digit,
      line: strip.line + direction,
      previous: { digit: strip.digit, line: strip.line },
    };
    setStrip(current);
  }

  const { line, previous } = current;
  useEffect(() => {
    position.set(withTiming(line, timings.tick));
  }, [line, position]);

  const stripStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -position.get() * height }],
  }));

  return (
    <Animated.View style={stripStyle}>
      <Text
        maxFontSizeMultiplier={maxScale}
        style={[style, { transform: [{ translateY: line * height }] }]}
      >
        {digit}
      </Text>
      {previous ? (
        <Text
          maxFontSizeMultiplier={maxScale}
          style={[
            style,
            styles.previous,
            { minWidth: style.fontSize, transform: [{ translateY: previous.line * height }] },
          ]}
        >
          {previous.digit}
        </Text>
      ) : null}
    </Animated.View>
  );
}

type Strip = {
  digit: string;
  line: number;
  previous: { digit: string; line: number } | null;
};

function isDigit(char: string) {
  return char >= '0' && char <= '9';
}

function digitsOf(text: string) {
  return Number(text.replace(/\D/g, ''));
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', overflow: 'hidden' },
  previous: { position: 'absolute', left: 0, top: 0 },
  tabular: { fontVariant: ['tabular-nums'] },
});
