/** For hill roads, with the halts at stops counted in. Where nothing is learned yet, the ETA uses it too. */
const AVERAGE_KMH = 35;

/** How long a bus takes for a stretch of road, in milliseconds. */
export const rideMs = (metres: number) => (metres / AVERAGE_KMH) * 3600;

/**
 * When the timetable brings a bus `metres` past its first stop. `day` is the start of its service
 * day (startOfDay), `departTime` "08:30" or "08:30:00", India time.
 */
export function timetableAt(day: number, departTime: string, metres: number) {
  const [hours = 0, minutes = 0] = departTime.split(':').map(Number);
  return day + (hours * 60 + minutes) * 60_000 + rideMs(metres);
}

/** Runs of a departure needed before its usual delay is believed. */
export const DELAY_SAMPLES = 3;

/** The usual delay of a departure in seconds, or null while too few runs were seen. */
export const usualDelayS = ({ typicalDelayS, delaySamples }: UsualDelay) =>
  delaySamples >= DELAY_SAMPLES ? typicalDelayS : null;

export type UsualDelay = { typicalDelayS: number | null; delaySamples: number };
