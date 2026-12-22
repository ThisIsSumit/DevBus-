/**
 * Profiling builds only: `EXPO_PUBLIC_PROFILE=1`. Expo writes the value into the bundle, so in any
 * other build this is `false` and everything behind it is left out. See docs/performance.md.
 */
export const PROFILING = process.env.EXPO_PUBLIC_PROFILE === '1';

const marked = new Set<string>();

/** Writes "DevBusPerf <name>" to logcat once; the profile script reads the time of that line. */
export function mark(name: string) {
  if (!PROFILING || marked.has(name)) return;
  marked.add(name);
  console.log(`DevBusPerf ${name}`);
}
