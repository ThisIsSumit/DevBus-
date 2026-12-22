import type { ComponentProps } from 'react';
import {
  Text as NativeText,
  TextInput as NativeTextInput,
  useWindowDimensions,
} from 'react-native';

/**
 * Text follows the phone's font size up to this much bigger. Every screen is laid out to work up
 * to it; past it, lines would push buttons off small phones.
 */
export const MAX_FONT_SCALE = 1.3;

/** How much bigger text is drawn than its token: the phone's font size, up to `max`. */
export function useTextScale(max = MAX_FONT_SCALE) {
  return Math.min(useWindowDimensions().fontScale, max);
}

/** React Native's Text, which grows with the phone's font size up to MAX_FONT_SCALE. */
export function Text({
  maxFontSizeMultiplier = MAX_FONT_SCALE,
  ...props
}: ComponentProps<typeof NativeText>) {
  return <NativeText maxFontSizeMultiplier={maxFontSizeMultiplier} {...props} />;
}

/** React Native's TextInput, which grows with the phone's font size up to MAX_FONT_SCALE. */
export function TextInput({
  maxFontSizeMultiplier = MAX_FONT_SCALE,
  ...props
}: ComponentProps<typeof NativeTextInput>) {
  return <NativeTextInput maxFontSizeMultiplier={maxFontSizeMultiplier} {...props} />;
}
