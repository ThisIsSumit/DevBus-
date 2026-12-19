import type { TextStyle } from 'react-native';

export const colors = {
  /** Primary, actions. */
  pine: '#136F53',
  pineDark: '#0D5440',
  /** Live buses ONLY. */
  saffron: '#F29F2E',
  /** You, your stop. */
  sky: '#2F6FEB',
  /** Text. */
  ink: '#15201B',
  /** Screen background. */
  paper: '#F5F3EE',
  surface: '#FFFFFF',
  line: '#E3DFD6',
  muted: '#5B6660',
  soft: '#3E4943',
  /** Delays, alerts. */
  signal: '#D6452F',
  mint: '#E1EEE8',
  sand: '#FDF0DC',
} as const;

/**
 * Names match the @expo-google-fonts exports, so the root layout can pass those exports
 * straight to useFonts. On Android each weight is its own family: never set fontWeight.
 */
export const fonts = {
  /** Big numbers, ETAs, headlines. */
  display: 'BricolageGrotesque_800ExtraBold',
  /** All UI text. */
  regular: 'Manrope_400Regular',
  semiBold: 'Manrope_600SemiBold',
  bold: 'Manrope_700Bold',
  extraBold: 'Manrope_800ExtraBold',
  /** Hindi. */
  hindi: 'NotoSansDevanagari_400Regular',
  hindiSemiBold: 'NotoSansDevanagari_600SemiBold',
  hindiBold: 'NotoSansDevanagari_700Bold',
} as const;

function text(
  fontFamily: (typeof fonts)[keyof typeof fonts],
  fontSize: number,
  lineHeight: number,
  letterSpacing = 0,
) {
  // includeFontPadding: false removes Android's extra space above and below text.
  return {
    fontFamily,
    fontSize,
    lineHeight,
    letterSpacing,
    includeFontPadding: false,
  } satisfies TextStyle;
}

/**
 * Sizes and weights are measured from the design PNGs (390 x 844 pt at 3x).
 *
 * The designs draw Bricolage with optical sizing, which the static font file lacks, so its
 * letters come out wider. The display letterSpacing values correct for that; keep them.
 */
export const type = {
  /** Arrival countdown: "06:58". */
  eta: text(fonts.display, 64, 68, -4.8),
  /** "DevBus" on the splash. */
  wordmark: text(fonts.display, 44, 48, -2.35),
  /** "What's your number?" */
  display: text(fonts.display, 34, 38, -1.15),
  /** Minutes on a bus card: "7". */
  minutes: text(fonts.display, 30, 34, -0.7),
  /** "Your bus is 5 min away" */
  headline: text(fonts.display, 28, 32, -0.7),
  /** Screen and sheet titles, stat numbers. */
  title: text(fonts.display, 26, 30, -0.7),
  /** Arrival time beside the countdown: "09:42". */
  clock: text(fonts.display, 24, 28, -1.5),
  /** Scheduled time on a card: "09:50". */
  clockSmall: text(fonts.display, 22, 26, -0.55),

  /** "Next at Hamirpur Bus Stand" */
  section: text(fonts.extraBold, 18, 24),
  button: text(fonts.extraBold, 16, 22),
  /** Intro paragraphs. */
  body: text(fonts.regular, 15.5, 23),
  /** Card and row titles: "From Una". */
  item: text(fonts.bold, 15, 20),
  /** Search field text. */
  input: text(fonts.semiBold, 15, 20),
  /** Stop names in the timeline. */
  stop: text(fonts.regular, 14, 20),
  /** Line under a sheet title. */
  subtitle: text(fonts.regular, 13.5, 20),
  /** "Arrives at your stop in" */
  label: text(fonts.semiBold, 13, 18),
  /** Text links. */
  link: text(fonts.bold, 13, 18),
  /** Second line of a card: "Live · 2 riders · on time". */
  meta: text(fonts.regular, 12.5, 19),
  /** Chips and status pills. */
  chip: text(fonts.bold, 12.5, 18),
  /** "3 buses" */
  count: text(fonts.bold, 12, 16),
  /** Uppercase headings: "REPEATING". */
  overline: text(fonts.extraBold, 12, 16, 1.05),
  /** Small times on cards. */
  time: text(fonts.regular, 11.5, 16),
  tab: text(fonts.semiBold, 11.5, 16),
  tabActive: text(fonts.bold, 11.5, 16),

  /** Hindi stop name under an English title. Size estimated by eye, not measured. */
  hindi: text(fonts.hindi, 13, 20),
} as const;

/** 4-pt grid: the key is the multiple, so space[4] is 16. */
export const space = {
  0: 0,
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  7: 28,
  8: 32,
  10: 40,
  12: 48,
  16: 64,
} as const;

/** Measured from the design PNGs. */
export const radii = {
  /** Map labels. */
  label: 8,
  /** Bus icon tile on a card. */
  tile: 13,
  /** Buttons and the alert card on the live bus screen, dialog buttons. */
  control: 16,
  /** Cards, inputs, option tiles, badges, the login button. */
  card: 18,
  /** Notification banner. */
  banner: 20,
  /** "You helped 14 people" card. */
  hero: 24,
  /** Home bottom sheet. */
  sheet: 28,
  /** Modal bottom sheets, such as Set alert. */
  sheetModal: 30,
  /** Arrival alert dialog. */
  dialog: 32,
  /** Chips, toggles, round buttons. */
  pill: 999,
} as const;

/** Minimum touch target, in points. */
export const minTouchTarget = 44;
