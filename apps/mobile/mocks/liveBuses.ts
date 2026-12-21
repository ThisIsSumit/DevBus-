import type { Direction, Fullness } from '@devbus/shared';

export type MockBus = {
  /** Its first trip has the id "{id}-1", the next one "{id}-2", and so on. */
  id: string;
  /** The code of its route, which is the same in every database. */
  routeCode: string;
  direction: Direction;
  /** Minutes to its last stop when the app starts. */
  minutesLeft: number;
  sharers: number;
  confidence: number;
  status: 'live' | 'delayed';
  fullness: Fullness | null;
  /** A rider said it broke down. */
  breakdown?: boolean;
};

/** What the Home, Search and Routes designs show. Mandi has no live bus on purpose. */
export const liveBuses: MockBus[] = [
  bus('una-a', 'HMR-UNA', 'inbound', 7, 2, 0.9, 'live', 'seatsFree'),
  bus('una-b', 'HMR-UNA', 'inbound', 34, 3, 0.95, 'delayed', 'packed'),
  bus('una-c', 'HMR-UNA', 'outbound', 25, 1, 0.4),
  bus('chandigarh-a', 'HMR-CHD', 'outbound', 145, 4, 0.95, 'live', 'standing'),
  bus('dharamshala-a', 'HMR-DSL', 'inbound', 18, 1, 0.35),
  bus('dharamshala-b', 'HMR-DSL', 'outbound', 58, 2, 0.85),
  bus('shimla-a', 'HMR-SML', 'outbound', 34, 3, 0.9),
];

function bus(
  id: string,
  routeCode: string,
  direction: Direction,
  minutesLeft: number,
  sharers: number,
  confidence: number,
  status: MockBus['status'] = 'live',
  fullness: MockBus['fullness'] = null,
): MockBus {
  return { id, routeCode, direction, minutesLeft, sharers, confidence, status, fullness };
}
