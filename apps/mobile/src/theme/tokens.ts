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

  // Not in the CLAUDE.md palette. Sampled from the design PNGs, which need them to match.
  /** Text and icons on sand or liveTint. */
  liveText: '#8A4E00',
  /** Small live dot in badges and cards. */
  liveDot: '#E08A12',
  /** Dashed low-confidence outline. */
  liveBorder: '#D98714',
  /** Low-confidence fill. */
  liveTint: '#FFF4E3',
  /** Behind signalText on a late bus. */
  lateTint: '#FBEDEA',
  /** Scheduled badges and cards. */
  neutral: '#EEECE6',
  /** Switched-off track, sheet handle, secondary button outline. */
  control: '#CFC9BC',
  /** Sheet close button, language toggle. */
  well: '#EAE6DC',
  /** Row separators on paper. */
  divider: '#ECE8DF',
  /** Route already travelled. */
  routePassed: '#9FB59A',
  /** Second line of text on ink. */
  onInkMuted: '#CFD8D3',
  /** Splash and sharing screens, on pine. */
  pineLight: '#18805F',
  pineDeep: '#0F5E46',
  pineMint: '#8FD3B8',
  /** Second line of text on pine. */
  onPineMuted: '#D7EBE3',
  /** Paragraph on the conductor's pine panel. */
  onPineBody: '#E7F0EE',
  /** Delay notice: outline, icon and text on lateTint. */
  lateLine: '#F1CFC8',
  lateIcon: '#B8341F',
  lateText: '#6E2114',
  /** Outline of a saved star is liveBorder; this one is not saved. */
  starOff: '#8C8A80',
  /** Bus windows. */
  cream: '#FFF6E6',
  /** Example text in an empty input. */
  placeholder: '#757575',
  /** sky, darkened so its text is readable on paper (4.7:1). Icons and dots stay sky. */
  skyText: '#2B66D9',
  /** signal, darkened so small error text is readable on paper. */
  signalText: '#BE3824',
  /** Illustrated map: ground and the two hill bands. */
  mapGround: '#E6EDE1',
  mapHill: '#D3DECC',
  mapHillSoft: '#D9E3D2',
  /** Rivers on the map. */
  mapWater: '#C3DCE8',
  /** pine, slightly see-through, for route lines on the map. */
  routeLine: 'rgba(19, 111, 83, 0.85)',
  /** Consent illustration: sky, three hill bands, dashes on the road. */
  hillSky: '#DDE8D8',
  hillFar: '#B9CFB2',
  hillMiddle: '#8FB38A',
  hillNear: '#5E9467',
  roadDash: '#C9C2B0',
  /** Rest of the progress bar, on pineDark. */
  pineTrack: '#2A8A6A',
  /** Two soft circles on the trip-complete card. */
  saffronSoft: '#F4AA48',
  /** Behind a sky icon. */
  skyTint: '#DCE8F7',
  /** Behind the icons of the report sheet. */
  iconWell: '#F0EDE6',
  /** Lock on a badge not earned yet. */
  locked: '#8A877E',
  /** Outer circle around the sharing bus. */
  mintDeep: '#CFE5DA',
  /** Riders' initials. */
  avatarBrown: '#7A4A2E',
  avatarPurple: '#5A3E7A',
  avatarSlate: '#3B5560',
  /** Ink behind bottom sheets. */
  scrim: 'rgba(21, 32, 27, 0.5)',
  /** Ink behind dialogs. */
  scrimStrong: 'rgba(21, 32, 27, 0.55)',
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
 * The designs set headlines tighter than the font's own spacing; letterSpacing carries that.
 */
export const type = {
  /** Arrival countdown: "06:58". */
  eta: text(fonts.display, 64, 68, -2.05),
  /** "DevBus" on the splash. */
  wordmark: text(fonts.display, 44, 48, -2.35),
  /** "What's your number?" */
  display: text(fonts.display, 34, 38, -1.15),
  /** "Share the bus, not yourself." */
  hero: text(fonts.display, 31, 35, -1.03),
  /** "You're the bus now." */
  sharing: text(fonts.display, 32, 36, -1.03),
  /** Minutes inside the onboarding ring: "5". */
  ringMinutes: text(fonts.display, 48, 48),
  /** Time left inside the arrival ring: "5:00". */
  ringTime: text(fonts.display, 34, 38, -0.8),
  /** Minutes on the cards of the alert sheet. */
  option: text(fonts.display, 26, 29, -0.25),
  /** Minutes on a bus card: "7". */
  minutes: text(fonts.display, 30, 32, -0.4),
  /** "Your bus is 5 min away" */
  headline: text(fonts.display, 28, 32, -0.48),
  /** "On duty" */
  onDuty: text(fonts.display, 28, 32, -0.25),
  /** "One conductor keeps a whole bus live." */
  pledge: text(fonts.display, 30, 34, -1),
  /** Screen and sheet titles, stat numbers. */
  title: text(fonts.display, 26, 30, -0.48),
  /** Time of a repeating alert: "8:30". */
  alertTime: text(fonts.display, 20, 24, -0.45),
  /** Departure in a conductor's shift: "07:30". */
  tripTime: text(fonts.display, 18, 22, -0.28),
  /** Arrival time beside the countdown: "09:42". */
  clock: text(fonts.display, 24, 28, -0.33),
  /** Scheduled time on a card: "09:50". */
  clockSmall: text(fonts.display, 22, 26, -0.35),

  /** "min" beside the minutes. */
  minutesUnit: text(fonts.display, 14, 18, -0.1),

  /** "DevBus" in the onboarding header. */
  brand: text(fonts.display, 20, 24, -0.2),
  /** The same word in the consent header, set tighter there. */
  brandTight: text(fonts.display, 20, 24, -0.65),

  /** "Next at Hamirpur Bus Stand" */
  section: text(fonts.extraBold, 18, 24),
  /** 56 pt buttons. */
  button: text(fonts.extraBold, 16, 22),
  /** 54 pt buttons. */
  buttonMedium: text(fonts.bold, 16, 22),
  /** 44 pt buttons and centred text links. */
  buttonSmall: text(fonts.bold, 14, 20),
  /** Dialog buttons and "New alert". */
  buttonCompact: text(fonts.extraBold, 15, 20),
  /** Onboarding paragraphs. */
  lead: text(fonts.regular, 16, 24, 0.15),
  /** Intro paragraphs. */
  body: text(fonts.regular, 15.5, 23),
  /** Card and row titles: "From Una". */
  item: text(fonts.bold, 15, 20),
  /** "From Una → Hamirpur" above the countdown. */
  trip: text(fonts.bold, 14, 20),
  /** "Alert me 5 min before" */
  alert: text(fonts.bold, 14.5, 20),
  /** Phone number while typing. */
  phone: text(fonts.bold, 19, 26, 1),
  /** "+91" */
  prefix: text(fonts.bold, 17, 24),
  /** Bold words inside a body paragraph. */
  bodyStrong: text(fonts.bold, 15.5, 23),
  /** "Where are you going?" on the map. */
  input: text(fonts.semiBold, 15, 20),
  /** The same field while typing. */
  searchInput: text(fonts.bold, 16, 22),
  /** Stop names in the timeline. */
  stop: text(fonts.regular, 14, 20),
  /** "Bus is here" */
  stopCurrent: text(fonts.bold, 14, 20),
  /** Your stop in the timeline. */
  stopYours: text(fonts.extraBold, 15, 20),
  stopTime: text(fonts.regular, 13, 18),
  stopTimeYours: text(fonts.extraBold, 14, 20),
  /** "Buzz at 09:37" and the title of a screen inside a tab. */
  cardTitle: text(fonts.bold, 17, 24),
  /** Second line of the next alert. */
  cardDetail: text(fonts.regular, 13, 19, -0.08),
  /** Delay notice. */
  notice: text(fonts.regular, 13.5, 19, -0.06),
  noticeStrong: text(fonts.bold, 13.5, 19, -0.06),
  /** "Live now" and "Saved" */
  segment: text(fonts.bold, 14.3, 21),
  /** "Hamirpur ↔ Una" on a card, and in a form. */
  routeName: text(fonts.bold, 15.4, 21),
  routeNameLarge: text(fonts.bold, 15.8, 22),
  /** "Hamirpur → Una" in a conductor's shift. */
  dutyTrip: text(fonts.semiBold, 14, 20),
  /** Centred message in a dialog or confirmation. */
  message: text(fonts.regular, 15, 22),
  /** Bold words inside a message. */
  messageStrong: text(fonts.bold, 15, 22),
  /** Line under a sheet title. */
  subtitle: text(fonts.regular, 13.5, 20),
  /** The same on two lines. */
  subtitleLong: text(fonts.regular, 13.5, 18, -0.06),
  subtitleStrong: text(fonts.bold, 13.5, 20),
  /** Consent paragraph, and the two lines of a promise. */
  consentBody: text(fonts.regular, 15, 22, -0.06),
  promise: text(fonts.bold, 15, 20, 0.12),
  promiseDetail: text(fonts.regular, 13, 19, 0.02),
  /** "Arrives at your stop in" */
  label: text(fonts.semiBold, 13, 18),
  /** Text links. */
  link: text(fonts.bold, 13, 18),
  /** Second line of a card: "Live · 2 riders · on time". */
  meta: text(fonts.regular, 12.5, 19, -0.1),
  /** Stop name under the arrival time. */
  place: text(fonts.regular, 12, 17),
  /** "2 riders sharing", "Live · updated 3 s ago" on the live bus screen. */
  fact: text(fonts.bold, 12.4, 18),
  /** Chips and status pills. */
  chip: text(fonts.bold, 12.5, 18),
  /** Recent searches. */
  chipMedium: text(fonts.semiBold, 14, 20),
  /** Riders' initials. */
  avatar: text(fonts.extraBold, 13, 18),
  /** "2 live" */
  badge: text(fonts.extraBold, 12, 16),
  /** "3 buses", status pills, map labels. */
  count: text(fonts.bold, 12, 16),
  /** Uppercase headings: "REPEATING". */
  overline: text(fonts.extraBold, 12, 16, 1.05),
  /** "TRIP COMPLETE · UNA → HAMIRPUR" */
  overlineLarge: text(fonts.bold, 13, 18, 1.02),
  /** "people helped" */
  stat: text(fonts.regular, 12.5, 17),
  /** "people saw your bus today" */
  statStrong: text(fonts.semiBold, 12.4, 17, 0.08),
  /** Small times on cards. */
  time: text(fonts.regular, 11.5, 16),
  tab: text(fonts.semiBold, 11.5, 16),
  tabActive: text(fonts.bold, 11.5, 16),

  /** Hindi tagline on the splash. */
  hindiTagline: text(fonts.hindiSemiBold, 17.7, 26),
  /** "EN" and "हिंदी" in the language toggle. */
  language: text(fonts.bold, 13, 18),
  languageHindi: text(fonts.hindiSemiBold, 13, 18),
  /** Hindi line on the onboarding slides. */
  hindiLead: text(fonts.hindiSemiBold, 15, 24),
  /** Hindi stop name under an English title. */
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
  /** Notification banner, route cards. */
  banner: 20,
  /** "You helped 14 people" card. */
  hero: 24,
  /** Conductor's duty card. */
  duty: 26,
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
