import { durations } from '@/theme/motion';

/** Milliseconds from the first frame. Everything has settled by `end`. */
export const timeline = {
  pin: 0,
  /** When the falling pin first touches the ground. */
  shadow: 250,
  backHills: 200,
  frontHills: 350,
  road: 500,
  /** Starts behind the road's leading end, and never catches it. */
  bus: 850,
  name: 1200,
  hindi: 1350,
  english: 1500,
  dots: 1650,
  end: 2600,
} as const;

/** How long the finished picture stays up with Reduce Motion on. */
export const REDUCED_HOLD = 800;

/** Between neighbouring loading dots. */
export const DOT_STEP = durations.blink / 2;
