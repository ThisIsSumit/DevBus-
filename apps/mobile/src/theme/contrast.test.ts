import { expect, it } from 'vitest';

import { colors } from './tokens';

type Color = keyof typeof colors;

/** WCAG 2 contrast ratio of two #RRGGBB colours. */
export function contrast(a: string, b: string) {
  const luminance = (hex: string) => {
    const [r = 0, g = 0, bl = 0] = [1, 3, 5].map((at) => {
      const channel = parseInt(hex.slice(at, at + 2), 16) / 255;
      return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

/** Text colour, and every background the app puts it on. */
const text: [Color, Color[]][] = [
  [
    'ink',
    ['paper', 'surface', 'mint', 'sand', 'neutral', 'well', 'saffron', 'liveTint', 'iconWell'],
  ],
  ['soft', ['paper', 'surface', 'neutral', 'well']],
  ['muted', ['paper', 'surface', 'neutral', 'well']],
  ['pine', ['paper', 'surface', 'mint', 'well']],
  ['pineDark', ['mint']],
  ['skyText', ['paper', 'surface']],
  ['liveText', ['sand', 'liveTint', 'surface']],
  ['signalText', ['paper', 'surface', 'lateTint']],
  ['lateText', ['lateTint']],
  ['placeholder', ['surface']],
  [
    'surface',
    ['pine', 'pineDark', 'pineDeep', 'ink', 'avatarBrown', 'avatarPurple', 'avatarSlate'],
  ],
  ['paper', ['ink']],
  ['onPineMuted', ['pine', 'pineDark']],
  ['onPineBody', ['pine']],
  ['onInkMuted', ['ink']],
];

/** Icons, outlines and dots: WCAG asks 3:1 of what is needed to see them. */
const marks: [Color, Color[]][] = [
  // The icon of a failed load sits on sand.
  ['signal', ['paper', 'surface', 'sand']],
  ['sky', ['paper', 'surface', 'skyTint']],
  ['muted', ['control']],
  ['pine', ['control', 'mint']],
  ['saffron', ['ink']],
  ['control', ['pine']],
];

const below = (pairs: [Color, Color[]][], least: number) =>
  pairs.flatMap(([front, backs]) =>
    backs
      .map((back) => ({
        pair: `${front} on ${back}`,
        ratio: contrast(colors[front], colors[back]),
      }))
      .filter(({ ratio }) => ratio < least)
      .map(({ pair, ratio }) => `${pair}: ${ratio.toFixed(2)}`),
  );

it('makes every text at least 4.5:1 against what it is on', () => {
  expect(below(text, 4.5)).toEqual([]);
});

it('makes icons and outlines at least 3:1', () => {
  expect(below(marks, 3)).toEqual([]);
});

it('measures contrast as WCAG does', () => {
  expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21);
  expect(contrast('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2);
});
