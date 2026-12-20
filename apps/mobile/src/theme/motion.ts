import {
  Easing,
  ReduceMotion,
  type WithSpringConfig,
  type WithTimingConfig,
} from 'react-native-reanimated';

/** Milliseconds. */
export const durations = {
  /** Press feedback. */
  fast: 120,
  /** Fades and colour changes. */
  base: 220,
  /** A row or card rising into place. */
  enter: 360,
  /** Delay between neighbours in a staggered list. */
  stagger: 60,
  /** PopIn: growing past full size, then settling. */
  popOut: 200,
  popSettle: 140,
  /** One swing of a wiggling bell. */
  wiggle: 70,
  /** One swing of a shaking field. */
  shake: 50,
  /** A route or check drawing itself. */
  draw: 900,
  /** The splash pin falling and bouncing. */
  drop: 700,
  /** The splash road drawing itself, and the bus driving up it. */
  drive: 1400,
  /** Half a blink of a loading dot. */
  blink: 400,
  /** The onboarding ring emptying as the minutes count down. */
  countdown: 1800,
  /** Half a bob of the bus while you share. */
  bob: 1100,
  /** Impact numbers counting up from zero. */
  countUp: 1100,
  /** Confetti from the trip-complete card. */
  confetti: 2000,
  /** One ETA digit rolling to the next. */
  tick: 320,
  /** One full cycle of the live ring. */
  pulse: 1600,
  /** The server sends a bus position at most every 3 s (docs/architecture.md). */
  glide: 3000,
} as const;

export const easings = {
  /** Constant speed, so a bus does not slow down at every update. */
  glide: Easing.linear,
  /** The ring leaves quickly, then fades out. */
  pulse: Easing.out(Easing.cubic),
  tick: Easing.out(Easing.cubic),
  standard: Easing.bezier(0.2, 0, 0, 1),
  settle: Easing.out(Easing.quad),
  inOut: Easing.inOut(Easing.quad),
  bounce: Easing.bounce,
} as const;

/**
 * ReduceMotion.System makes these jump straight to the end value when Reduce Motion is on:
 * buses step and digits swap. Still check useReducedMotion() before showing a pulse ring
 * or running a per-second countdown.
 */
export const timings = {
  fast: {
    duration: durations.fast,
    easing: easings.standard,
    reduceMotion: ReduceMotion.System,
  },
  base: {
    duration: durations.base,
    easing: easings.standard,
    reduceMotion: ReduceMotion.System,
  },
  enter: {
    duration: durations.enter,
    easing: easings.standard,
    reduceMotion: ReduceMotion.System,
  },
  popOut: {
    duration: durations.popOut,
    easing: easings.settle,
    reduceMotion: ReduceMotion.System,
  },
  popSettle: {
    duration: durations.popSettle,
    easing: easings.inOut,
    reduceMotion: ReduceMotion.System,
  },
  wiggle: {
    duration: durations.wiggle,
    easing: easings.inOut,
    reduceMotion: ReduceMotion.System,
  },
  shake: {
    duration: durations.shake,
    easing: easings.inOut,
    reduceMotion: ReduceMotion.System,
  },
  draw: {
    duration: durations.draw,
    easing: easings.inOut,
    reduceMotion: ReduceMotion.System,
  },
  drop: {
    duration: durations.drop,
    easing: easings.bounce,
    reduceMotion: ReduceMotion.System,
  },
  drive: {
    duration: durations.drive,
    easing: easings.inOut,
    reduceMotion: ReduceMotion.System,
  },
  blink: {
    duration: durations.blink,
    easing: easings.inOut,
    reduceMotion: ReduceMotion.System,
  },
  countdown: {
    duration: durations.countdown,
    easing: easings.inOut,
    reduceMotion: ReduceMotion.System,
  },
  bob: {
    duration: durations.bob,
    easing: easings.inOut,
    reduceMotion: ReduceMotion.System,
  },
  confetti: {
    duration: durations.confetti,
    easing: Easing.linear,
    reduceMotion: ReduceMotion.System,
  },
  tick: {
    duration: durations.tick,
    easing: easings.tick,
    reduceMotion: ReduceMotion.System,
  },
  pulse: {
    duration: durations.pulse,
    easing: easings.pulse,
    reduceMotion: ReduceMotion.System,
  },
  glide: {
    duration: durations.glide,
    easing: easings.glide,
    reduceMotion: ReduceMotion.System,
  },
} as const satisfies Record<string, WithTimingConfig>;

/** mass is explicit because Reanimated 4 defaults to 4, which makes 18/180 bounce hard. */
export const springs = {
  /** Sheets and cards. */
  sheet: {
    damping: 18,
    stiffness: 180,
    mass: 1,
    reduceMotion: ReduceMotion.System,
  },
  /** Press feedback: stiffer, so a quick tap still registers. */
  press: {
    damping: 20,
    stiffness: 400,
    mass: 1,
    reduceMotion: ReduceMotion.System,
  },
} as const satisfies Record<string, WithSpringConfig>;
