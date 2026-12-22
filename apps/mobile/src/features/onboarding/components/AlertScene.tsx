import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { PopIn, RollingNumber, Wiggle } from '@/components/motion';
import { Icon } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { typeFor } from '@/theme/hindi';
import { durations, timings } from '@/theme/motion';
import { colors, radii, type } from '@/theme/tokens';

import { SCENE, type SceneProps } from './scene';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const RING = { size: 124, radius: 56, stroke: 12 };
const LENGTH = 2 * Math.PI * RING.radius;
/** How much of the ring is left at 5 minutes. */
const LEFT = 0.7;
const MINUTES = [7, 6, 5];

const BUBBLE_AT = durations.countdown;
const BELL_AT = BUBBLE_AT + durations.popOut + durations.popSettle;

export function AlertScene({ playing }: SceneProps) {
  const { t } = useTranslation();
  const leave = t('onboarding.scene.leaveAt', { clock: '09:35' });
  return (
    <View style={SCENE}>
      <View style={styles.card}>
        <View style={styles.ring}>
          <Svg width={RING.size} height={RING.size} style={styles.ringTrack}>
            <RingCircle color={colors.neutral} />
          </Svg>
          {playing ? <Countdown /> : null}
        </View>
        <Text style={[typeFor(type.label, leave), styles.leave]}>{leave}</Text>
      </View>
      {playing ? <AlertBubble /> : null}
    </View>
  );
}

function Countdown() {
  const { t } = useTranslation();
  const away = t('onboarding.scene.away');
  const reduceMotion = useReducedMotion();
  const left = useSharedValue(reduceMotion ? LEFT : 1);
  const [step, setStep] = useState(reduceMotion ? MINUTES.length - 1 : 0);

  useEffect(() => {
    if (reduceMotion) return;
    left.set(withTiming(LEFT, timings.countdown));
    const timers = MINUTES.slice(1).map((_, index) =>
      setTimeout(() => setStep(index + 1), ((index + 1) * durations.countdown) / MINUTES.length),
    );
    return () => timers.forEach(clearTimeout);
  }, [left, reduceMotion]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: LENGTH * (1 - left.get()),
  }));

  return (
    <>
      <Svg width={RING.size} height={RING.size} style={styles.ringArc}>
        <AnimatedCircle
          cx={RING.size / 2}
          cy={RING.size / 2}
          r={RING.radius}
          fill="none"
          stroke={colors.pine}
          strokeWidth={RING.stroke}
          strokeLinecap="round"
          strokeDasharray={[LENGTH, LENGTH]}
          animatedProps={animatedProps}
        />
      </Svg>
      <RollingNumber value={MINUTES[step] ?? 5} style={styles.minutes} />
      <Text style={[typeFor(type.label, away), styles.away]}>{away}</Text>
    </>
  );
}

function RingCircle({ color }: { color: string }) {
  return (
    <Circle
      cx={RING.size / 2}
      cy={RING.size / 2}
      r={RING.radius}
      fill="none"
      stroke={color}
      strokeWidth={RING.stroke}
    />
  );
}

function AlertBubble() {
  const { t } = useTranslation();
  const title = t('onboarding.scene.busFrom');
  const detail = t('onboarding.scene.fromStop', { n: 5 });
  const [ringing, setRinging] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setRinging(true), BELL_AT);
    return () => clearTimeout(timer);
  }, []);

  return (
    <PopIn delay={BUBBLE_AT} style={styles.bubble}>
      <View style={styles.bell}>
        <Wiggle trigger={ringing}>
          <Icon name="bell" size={20} color={colors.ink} />
        </Wiggle>
      </View>
      <View>
        <Text style={[typeFor(bubbleTitle, title), styles.bubbleColor]}>{title}</Text>
        <Text style={[typeFor(bubbleText, detail), styles.bubbleTextColor]}>{detail}</Text>
      </View>
    </PopIn>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    left: 30,
    top: 40,
    width: 262,
    height: 232,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.sheet,
    backgroundColor: colors.surface,
  },
  ring: {
    width: RING.size,
    height: RING.size,
    marginTop: 42,
    alignItems: 'center',
    paddingTop: 29,
  },
  ringTrack: { position: 'absolute', left: 0, top: 0 },
  ringArc: { position: 'absolute', left: 0, top: 0, transform: [{ rotate: '-90deg' }] },
  minutes: { ...type.ringMinutes, color: colors.ink },
  away: { color: colors.muted },
  leave: { marginTop: 12, color: colors.muted },
  bubble: {
    position: 'absolute',
    right: 0,
    top: 0,
    height: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: 10,
    paddingRight: 14,
    borderRadius: radii.card,
    backgroundColor: colors.ink,
  },
  bell: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: colors.saffron,
  },
  bubbleColor: { color: colors.surface },
  bubbleTextColor: { color: colors.onInkMuted },
});

const bubbleTitle = { ...type.link, lineHeight: 17 };
const bubbleText = { ...type.stopTime, lineHeight: 17, letterSpacing: -0.1 };
