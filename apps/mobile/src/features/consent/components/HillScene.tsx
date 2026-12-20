import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { PulseRing } from '@/components/motion';
import { colors, radii } from '@/theme/tokens';

/** Traced from 07-location-consent.png, in points from the card's top left corner. */
const VIEW = { width: 358, height: 210 };
const VIEW_BOX = `0 0 ${VIEW.width} ${VIEW.height}`;

const BACK_HILLS = 'M0 120 60 70 110 105 175 45 240 100 290 60 358 110V210H0Z';
const MIDDLE_HILLS = 'M0 150 70 110 140 140 210 100 290 135 358 115V210H0Z';
const FRONT_HILLS = 'M0 180 90 160 180 178 270 150 358 168V210H0Z';
const ROAD = 'M-10 204.6C77.2 190.7 119 150.7 195.1 154.9S303.3 138.4 360 121.8';

const BUS = { left: 175, top: 128.9, width: 50, height: 28.1 };
const HALO = { x: 200, y: 142, size: 28 };

/** How much of a shortened scene is cut from the top, so the bus stays in view. */
const CUT_FROM_TOP = 0.75;

type HillSceneProps = {
  width: number;
  /** The scene is cut to this height on short phones. */
  maxHeight: number;
  /** A live bus on the road. Without it the road is empty. */
  bus: boolean;
};

/** Decorative: the text below it says the same thing. */
export function HillScene({ width, maxHeight, bus }: HillSceneProps) {
  const scale = width / VIEW.width;
  const size = { width, height: VIEW.height * scale };
  const height = Math.min(size.height, maxHeight);
  const halo = HALO.size * scale;

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.card, { width, height }]}
    >
      <View style={[styles.layer, size, { top: (height - size.height) * CUT_FROM_TOP }]}>
        <Svg {...size} viewBox={VIEW_BOX} fill="none">
          <Path d={BACK_HILLS} fill={colors.hillFar} />
          <Path d={MIDDLE_HILLS} fill={colors.hillMiddle} />
          <Path d={FRONT_HILLS} fill={colors.hillNear} />
          <Path d={ROAD} stroke={colors.paper} strokeWidth={14} />
          <Path d={ROAD} stroke={colors.roadDash} strokeWidth={2} strokeDasharray={[6, 8]} />
        </Svg>
        {bus ? (
          <>
            <PulseRing
              color={colors.saffron}
              size={halo}
              style={[
                styles.layer,
                {
                  left: HALO.x * scale - halo / 2,
                  top: HALO.y * scale - halo / 2,
                  width: halo,
                  height: halo,
                },
              ]}
            >
              <View style={[styles.halo, { width: halo, height: halo }]} />
            </PulseRing>
            <View style={[styles.layer, { left: BUS.left * scale, top: BUS.top * scale }]}>
              <Svg
                width={BUS.width * scale}
                height={BUS.height * scale}
                viewBox={`0 0 ${BUS.width} ${BUS.height}`}
              >
                <Rect
                  x={1}
                  y={1}
                  width={48}
                  height={22}
                  rx={6}
                  fill={colors.saffron}
                  stroke={colors.ink}
                  strokeWidth={2}
                />
                {[6, 18, 30].map((x) => (
                  <Rect key={x} x={x} y={5} width={9} height={7} rx={2} fill={colors.cream} />
                ))}
                <Circle cx={12} cy={24} r={4} fill={colors.ink} />
                <Circle cx={38} cy={24} r={4} fill={colors.ink} />
              </Svg>
            </View>
          </>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { overflow: 'hidden', borderRadius: radii.hero, backgroundColor: colors.hillSky },
  layer: { position: 'absolute' },
  halo: { borderRadius: radii.pill, backgroundColor: colors.saffron },
});
