import type { TextStyle } from 'react-native';

import { fonts } from './tokens';

const hindiFonts: Record<string, string> = {
  [fonts.display]: fonts.hindiBold,
  [fonts.extraBold]: fonts.hindiBold,
  [fonts.bold]: fonts.hindiBold,
  [fonts.semiBold]: fonts.hindiSemiBold,
  [fonts.regular]: fonts.hindi,
};

/** Devanagari has marks above and below the letters, which tight lines would cut off. */
const LINE_HEIGHT = 1.45;

type TypeToken = TextStyle & { fontFamily: string; fontSize: number; lineHeight: number };

/** The `type` token to use for this text: the same size in the Hindi font when it is Hindi. */
export function typeFor(token: TypeToken, text: string): TypeToken {
  if (!/[\u0900-\u097F]/.test(text)) return token;
  return {
    ...token,
    fontFamily: hindiFonts[token.fontFamily] ?? token.fontFamily,
    lineHeight: Math.max(token.lineHeight, Math.round(token.fontSize * LINE_HEIGHT)),
    letterSpacing: 0,
  };
}
