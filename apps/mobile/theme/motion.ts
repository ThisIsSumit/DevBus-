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

export const springs = {
  /** Sheets and cards. */
  sheet: {
    damping: 18,
    stiffness: 180,
    reduceMotion: ReduceMotion.System,
  },
} as const satisfies Record<string, WithSpringConfig>;
