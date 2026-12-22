import { useEffect } from 'react';
import { useFrameCallback } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

const WINDOW_MS = 5000;

const log = (ui: number) => console.log(`DevBusPerf fps ui=${ui.toFixed(1)}`);
const logJs = (js: number) => console.log(`DevBusPerf fps js=${js.toFixed(1)}`);

/**
 * Frames a second on the UI thread, where markers glide, and on the JS thread, every 5 seconds.
 * Draws nothing. Mounted only in profiling builds.
 */
export function FpsMeter() {
  useFrameCallback(() => {
    'worklet';
    const now = performance.now();
    const state = (globalThis as { __fps?: { from: number; frames: number } }).__fps ?? {
      from: now,
      frames: 0,
    };
    state.frames += 1;
    if (now - state.from >= WINDOW_MS) {
      scheduleOnRN(log, (state.frames * 1000) / (now - state.from));
      state.from = now;
      state.frames = 0;
    }
    (globalThis as { __fps?: typeof state }).__fps = state;
  });

  useEffect(() => {
    let frame = 0;
    let from = performance.now();
    let frames = 0;
    const tick = (now: number) => {
      frames += 1;
      if (now - from >= WINDOW_MS) {
        logJs((frames * 1000) / (now - from));
        from = now;
        frames = 0;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  return null;
}
