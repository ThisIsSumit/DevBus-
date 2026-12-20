import { useEffect } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path, Rect } from 'react-native-svg';
import { svgPathProperties } from 'svg-path-properties';

import { DrawPath, FadeRise } from '@/components/motion';
import { durations, timings } from '@/theme/motion';
import { colors } from '@/theme/tokens';

import { timeline } from '../timeline';

/**
 * Shapes keep the coordinates of 01-splash.png (390 x 844 pt). This is its bottom part, plus
 * 20 pt below the screen edge so no gap shows while the hills rise.
 */
const VIEW = { top: 604, width: 390, height: 260, bleed: 20 };
const VIEW_BOX = `0 ${VIEW.top} ${VIEW.width} ${VIEW.height}`;

const BACK_HILLS = 'M0 714 70 654 130 694 200 624 270 684 330 644 390 694V864H0Z';
const FRONT_HILLS = 'M0 754 80 704 160 739 240 694 320 734 390 714V864H0Z';
/** Starts and ends off screen, so the bus can drive in from outside. */
const ROAD =
  'M-24 837.8 0 831.5C83.5 809.5 123.2 764.5 199.4 771.8C275.6 779.1 320.9 748.8 390 735.3L394 734.5';

const BUS = { width: 40, height: 24 };
/** Where the bus parks, as a fraction of the road: 72%, matching the PNG. */
const BUS_STOP = 0.716;
/** From the middle of the road to the middle of the bus. */
const BUS_LIFT = 11;

const drive = sampleRoad(24);

export function HillRoad() {
  const { width } = useWindowDimensions();
  const scale = width / VIEW.width;
  const size = { width, height: VIEW.height * scale };

  return (
    <View style={[styles.scene, size, { bottom: -VIEW.bleed * scale }]}>
      <FadeRise delay={timeline.backHills} style={styles.layer}>
        <Svg {...size} viewBox={VIEW_BOX}>
          <Path d={BACK_HILLS} fill={colors.pineLight} />
        </Svg>
      </FadeRise>
      <FadeRise delay={timeline.frontHills} style={styles.layer}>
        <Svg {...size} viewBox={VIEW_BOX}>
          <Path d={FRONT_HILLS} fill={colors.pineDeep} />
        </Svg>
      </FadeRise>
      <View style={styles.layer}>
        <Svg {...size} viewBox={VIEW_BOX}>
          <DrawPath
            d={ROAD}
            delay={timeline.road}
            duration={durations.drive}
            stroke={colors.paper}
            strokeWidth={8}
          />
        </Svg>
      </View>
      <DrivingBus scale={scale} />
    </View>
  );
}

function DrivingBus({ scale }: { scale: number }) {
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    if (reduceMotion) return;
    progress.set(withDelay(timeline.bus, withTiming(1, timings.drive)));
  }, [progress, reduceMotion]);

  const width = BUS.width * scale;
  const height = BUS.height * scale;

  const style = useAnimatedStyle(() => {
    const p = progress.get();
    return {
      transform: [
        { translateX: interpolate(p, drive.at, drive.x) * scale - width / 2 },
        { translateY: interpolate(p, drive.at, drive.y) * scale - height / 2 },
        { rotate: `${interpolate(p, drive.at, drive.angle)}deg` },
      ],
    };
  });

  return (
    <Animated.View style={[styles.bus, { width, height }, style]}>
      <Svg width={width} height={height} viewBox={`0 0 ${BUS.width} ${BUS.height}`}>
        <Rect
          x={1}
          y={1}
          width={38}
          height={22}
          rx={6}
          fill={colors.saffron}
          stroke={colors.ink}
          strokeWidth={2}
        />
        <Rect x={7} y={6} width={7} height={12} rx={2} fill={colors.cream} />
        <Rect x={17} y={6} width={6} height={12} rx={2} fill={colors.cream} />
        <Rect x={26} y={6} width={7} height={12} rx={2} fill={colors.cream} />
      </Svg>
    </Animated.View>
  );
}

/** Bus centre (relative to the scene) and tilt, at even steps from the road's start to BUS_STOP. */
function sampleRoad(steps: number) {
  const road = new svgPathProperties(ROAD);
  const length = road.getTotalLength() * BUS_STOP;
  const samples = Array.from({ length: steps + 1 }, (_, step) => {
    const at = step / steps;
    const { x, y, tangentX, tangentY } = road.getPropertiesAtLength(length * at);
    return {
      at,
      x: x + tangentY * BUS_LIFT,
      y: y - tangentX * BUS_LIFT - VIEW.top,
      angle: (Math.atan2(tangentY, tangentX) * 180) / Math.PI,
    };
  });
  return {
    at: samples.map((sample) => sample.at),
    x: samples.map((sample) => sample.x),
    y: samples.map((sample) => sample.y),
    angle: samples.map((sample) => sample.angle),
  };
}

const styles = StyleSheet.create({
  scene: { position: 'absolute', left: 0 },
  layer: { position: 'absolute', left: 0, top: 0 },
  bus: { position: 'absolute', left: 0, top: 0 },
});
