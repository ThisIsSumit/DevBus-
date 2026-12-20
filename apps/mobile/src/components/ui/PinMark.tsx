import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { colors } from '@/theme/tokens';

/** The DevBus pin: 96 pt wide on the splash, 18 in the arrival banner. */
export function PinMark({ width }: { width: number }) {
  return (
    <Svg width={width} height={width * 1.25} viewBox="0 0 96 120">
      <Path
        d="M48 0C20 0 0 21 0 48c0 29.5 36.6 62.6 48 72 11.4-9.4 48-42.5 48-72C96 21 76 0 48 0Z"
        fill={colors.saffron}
      />
      <Rect x={24} y={21.4} width={48} height={45.8} rx={11} fill={colors.ink} />
      <Rect x={30} y={27.4} width={36} height={17} rx={3.5} fill={colors.cream} />
      <Circle cx={33.5} cy={56.3} r={3.9} fill={colors.saffron} />
      <Circle cx={62.5} cy={56.3} r={3.9} fill={colors.saffron} />
    </Svg>
  );
}
