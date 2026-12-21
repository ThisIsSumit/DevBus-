import type { LiveBus, Room, ServerToClientEvents } from '@devbus/shared';

/** Handlers by event name. The names and payloads are the server's own Socket.IO events. */
export type LiveListener = Partial<ServerToClientEvents> & {
  /** Connected again: some updates never came, so ask for the live buses once more. */
  missed?: () => void;
};

/** Where live buses come from. */
export interface LiveService {
  /** The buses live on a route right now. Subscribe first, so no update is missed. */
  getLiveBuses(routeId: string): Promise<LiveBus[]>;
  /**
   * Joins a room made with routeRoom() or stopRoom(). Returns the function that leaves it. An update
   * does not say which room it is for, so a listener also hears about the app's other rooms.
   */
  subscribe(room: Room, listener: LiveListener): () => void;
}
