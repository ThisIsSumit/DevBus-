/** For hill roads, with the halts at stops counted in. Later: learned from segment_times. */
const AVERAGE_KMH = 35;

/** How long a bus takes for a stretch of road, in milliseconds. */
export const rideMs = (metres: number) => (metres / AVERAGE_KMH) * 3600;
