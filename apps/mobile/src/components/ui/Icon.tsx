import type { ReactElement } from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

/** Drawn on a 24 x 24 grid with a 2 pt round stroke, traced from the design PNGs. */
const glyphs = {
  alert: <Path d="M12 3.6 21 19.5H3ZM12 10v3.6M12 16.6v.1" />,
  arrowRight: <Path d="M5.5 12h13M13 6.5l5.5 5.5-5.5 5.5" />,
  back: <Path d="M14.8 5.3 8.1 12l6.7 6.7" />,
  battery: (
    <>
      <Rect x={2.5} y={7.5} width={14.2} height={9} rx={2.5} />
      <Path d="M17.7 12h1.9" strokeLinecap="butt" />
      <Path d="M4.4 12h6.2" strokeWidth={5.9} strokeLinecap="butt" />
    </>
  ),
  ban: (
    <>
      <Circle cx={12} cy={12} r={9} />
      <Path d="m5.7 5.7 12.6 12.6" />
    </>
  ),
  bell: (
    <Path d="M4 16.8C5.8 15.2 6 12.8 6 10a6 6 0 0 1 12 0c0 2.8.2 5.2 2 6.8ZM10.3 20.3a1.8 1.8 0 0 0 3.4 0" />
  ),
  bus: (
    <>
      <Rect x={5.2} y={3.6} width={13.6} height={14.4} rx={3.3} />
      <Path d="M5.2 11h13.6M8.6 18.8v.4M15.4 18.8v.4" />
    </>
  ),
  /** With its headlights, for large sizes. */
  busFront: (
    <>
      <Rect x={5} y={3} width={14} height={15} rx={4} />
      <Path d="M5 11h14M8.5 18v2.1M15.5 18v2.1" strokeLinecap="butt" />
      <Path d="M8.5 14.5v.01M15.5 14.5v.01" strokeWidth={3.1} />
    </>
  ),
  check: <Path d="m5.5 12.6 4.2 4.2 8.8-9" />,
  chevronDown: <Path d="M7.6 9.4 12 13.8l4.4-4.4" />,
  chevronRight: <Path d="M9.2 5.3 15.9 12l-6.7 6.7" />,
  clock: (
    <>
      <Circle cx={12} cy={12} r={8} />
      <Path d="M12 7.8V12l2.8 1.7" />
    </>
  ),
  clockLarge: (
    <>
      <Circle cx={12} cy={12} r={9} />
      <Path d="M12 7v5l3 2" />
    </>
  ),
  close: <Path d="m7.4 7.4 9.2 9.2M16.6 7.4l-9.2 9.2" />,
  cloudRain: (
    <Path d="M7 18a4 4 0 0 1-.9-4 6 6 0 1 1 10.5-3.8 4 4 0 1 1 .9 7.8ZM9 20.2v1.6M13 20.2v1.6" />
  ),
  /** Consent records and other papers. */
  document: <Path d="M6 3h8.5L19 7.5V21H6ZM14 3v5h5M9 12.5h6M9 16.5h6" />,
  download: <Path d="M12 3.5v11.5M7 10l5 5 5-5M4.5 19.5h15" />,
  eyeOff: (
    <Path d="m3 3 18 18M10.6 6.1A9 9 0 0 1 12 6c5 0 9 6 9 6a17 17 0 0 1-2.9 3.5M6.6 7.7A13 13 0 0 0 3 12s4 6 9 6a8.6 8.6 0 0 0 4-1" />
  ),
  flag: <Path d="M6.3 20V4.1h10.3l-1.8 3.7 1.8 3.6H6.3" />,
  locate: (
    <>
      <Circle cx={12} cy={12} r={3.8} />
      <Path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3" />
    </>
  ),
  /** Language. */
  globe: (
    <>
      <Circle cx={12} cy={12} r={8.8} />
      <Path d="M3.2 12h17.6M12 3.2c2.4 2.4 3.6 5.3 3.6 8.8s-1.2 6.4-3.6 8.8c-2.4-2.4-3.6-5.3-3.6-8.8S9.6 5.6 12 3.2Z" />
    </>
  ),
  info: (
    <>
      <Circle cx={12} cy={12} r={8.8} />
      <Path d="M12 11v5.5M12 7.8v.1" />
    </>
  ),
  lock: (
    <>
      <Rect x={5.9} y={10.8} width={12.2} height={9.3} rx={2.5} />
      <Path d="M9 10.8V8a3 3 0 0 1 6 0v2.8" />
    </>
  ),
  map: <Path d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20ZM9 4v13.5M15 6.5V20" />,
  mic: (
    <>
      <Rect x={9} y={3} width={6} height={11} rx={3} />
      <Path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </>
  ),
  mountain: <Path d="M3 20 9 8.8l4 6.3 3-4.3L21 20Z" />,
  people: (
    <>
      <Circle cx={10} cy={8} r={3} />
      <Path d="M3 20a7 7 0 0 1 14 0M17 5a3 3 0 0 1 0 6M17 14.2a6.5 6.5 0 0 1 4 5.8" />
    </>
  ),
  person: (
    <>
      <Circle cx={12} cy={7.6} r={4} />
      <Path d="M4 21a8 8 0 0 1 16 0" />
    </>
  ),
  pin: (
    <>
      <Path d="M12 21c-4-4.4-6.2-7.6-6.2-11a6.2 6.2 0 0 1 12.4 0c0 3.4-2.2 6.6-6.2 11Z" />
      <Circle cx={12} cy={10} r={2.1} />
    </>
  ),
  plus: <Path d="M12 5.5v13M5.5 12h13" />,
  question: (
    <>
      <Circle cx={12} cy={12} r={9} />
      <Path d="M9 9a3 3 0 1 1 5.2 2.1C13 12.2 12 12.9 12 14.2M12 17.9v.1" />
    </>
  ),
  route: (
    <>
      <Circle cx={18.1} cy={6} r={2.3} />
      <Circle cx={6} cy={17.9} r={2.3} />
      <Path d="M15.8 6H8.9a3 3 0 0 0 0 6h6.2a2.95 2.95 0 0 1 0 5.9H8.3" />
    </>
  ),
  search: (
    <>
      <Circle cx={10.8} cy={10.8} r={6.5} />
      <Path d="m15.5 15.5 4 4" />
    </>
  ),
  share: <Path d="M12 15.3V4.8M7.4 9.3 12 4.7l4.6 4.6M5.8 14.4v4.4h12.4v-4.4" />,
  /** Privacy. */
  shield: (
    <Path d="M12 3.2 19.5 6v5.6c0 4.4-3 7.8-7.5 9.2-4.5-1.4-7.5-4.8-7.5-9.2V6ZM8.8 12l2.3 2.3 4.2-4.3" />
  ),
  signal: <Path d="M3.5 19v.01M7.9 15.6V19M12.3 12.1V19M16.7 8.6V19" />,
  signalOff: <Path d="M3.5 19v.01M7.9 15.6V19M12.3 12.1V19M16.7 8.6V19M3.5 4.5l17 15" />,
  star: (
    <Path d="M12 4.3 14.5 9.5 20.1 10.2 16 14.2 17 19.8 12 17.2 7 19.8 8 14.2 3.9 10.2 9.5 9.5Z" />
  ),
  sun: (
    <>
      <Circle cx={12} cy={12} r={2.6} />
      <Path d="M12 2.9v2.7M12 18.4v2.7M2.9 12h2.7M18.4 12h2.7M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" />
    </>
  ),
  thumbsUp: (
    <Path d="M7.7 18.9H5.1v-7.8h2.6ZM7.7 11.1l3.6-7A2.5 2.5 0 0 1 13 6.5v2.8h5a1.7 1.7 0 0 1 1.6 2l-1 6.2a1.7 1.7 0 0 1-1.7 1.4H7.7" />
  ),
  trash: <Path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" />,
  wrench: <Path d="M3 21 14 10l.6-3.7a4.2 4.2 0 0 1 5.6 5.6L10 21.9l-3.7-3.7" />,
} satisfies Record<string, ReactElement>;

export type IconName = keyof typeof glyphs;

type IconProps = {
  name: IconName;
  color: string;
  size?: number;
  /** Inside the outline: a saved star. */
  fill?: string;
};

/** Decorative: the surrounding control carries the accessibility label. */
export function Icon({ name, color, size = 22, fill = 'none' }: IconProps) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={fill}
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {glyphs[name]}
    </Svg>
  );
}
