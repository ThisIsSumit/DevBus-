import type { Direction, Fullness } from '@devbus/shared';

export type MockBus = {
  /** Its first trip has the id "{id}-1", the next one "{id}-2", and so on. */
  id: string;
  routeId: string;
  direction: Direction;
  /** Minutes to its last stop when the app starts. */
  minutesLeft: number;
  sharers: number;
  confidence: number;
  status: 'live' | 'delayed';
  fullness: Fullness | null;
};

/** What the Home, Search and Routes designs show. Mandi has no live bus on purpose. */
export const liveBuses: MockBus[] = [
  bus('una-a', 'una', 'inbound', 7, 2, 0.9, 'live', 'seatsFree'),
  bus('una-b', 'una', 'inbound', 34, 3, 0.95, 'delayed', 'packed'),
  bus('una-c', 'una', 'outbound', 25, 1, 0.4),
  bus('chandigarh-a', 'chandigarh', 'outbound', 145, 4, 0.95, 'live', 'standing'),
  bus('dharamshala-a', 'dharamshala', 'inbound', 18, 1, 0.35),
  bus('dharamshala-b', 'dharamshala', 'outbound', 58, 2, 0.85),
  bus('shimla-a', 'shimla', 'outbound', 34, 3, 0.9),
];

function bus(
  id: string,
  routeId: string,
  direction: Direction,
  minutesLeft: number,
  sharers: number,
  confidence: number,
  status: MockBus['status'] = 'live',
  fullness: MockBus['fullness'] = null,
): MockBus {
  return { id, routeId, direction, minutesLeft, sharers, confidence, status, fullness };
}
