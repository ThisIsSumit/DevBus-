import type { LiveBus, Room, ServerToClientEvents } from '@devbus/shared';

/** Handlers by event name. The names and payloads are the server's own Socket.IO events. */
export type LiveListener = Partial<ServerToClientEvents>;

/** Where live buses come from: the mock now, GET /routes/{id}/live and Socket.IO later. */
export interface LiveService {
  /** The buses live on a route right now. Subscribe first, so no update is missed. */
  getLiveBuses(routeId: string): Promise<LiveBus[]>;
  /** Joins a room made with routeRoom() or stopRoom(). Returns the function that leaves it. */
  subscribe(room: Room, listener: LiveListener): () => void;
}
