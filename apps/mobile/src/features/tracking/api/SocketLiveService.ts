import { routeLive, type LiveBus, type Room, type ServerToClientEvents } from '@devbus/shared';

import { api } from '../../../lib/api';
import { markOnline } from '../../../lib/connectivity';
import type { BusSocket } from '../../../lib/socket';

import type { LiveListener, LiveService } from './liveService';

const EVENTS = ['bus.position', 'bus.eta', 'trip.status', 'trip.report'] as const;

/**
 * GET /routes/{id}/live, kept up to date over one Socket.IO connection. It opens with the first
 * subscription, closes while the app is in the background, and comes back by itself after a loss.
 */
export class SocketLiveService implements LiveService {
  private socket: BusSocket | undefined;
  private active = true;
  /** Back in the foreground, and nobody has been told to ask for the buses yet. */
  private returning = false;
  private readonly rooms = new Map<Room, Set<LiveListener>>();

  constructor(private readonly createSocket: () => BusSocket) {}

  async getLiveBuses(routeId: string) {
    const { trips } = await api(`/v1/routes/${routeId}/live`, routeLive);
    // The runs nobody shares come with the times at each stop: see transitService.
    return trips.flatMap(({ source, confidence: _level, ...bus }): LiveBus[] =>
      source === 'live' ? [bus as LiveBus] : [],
    );
  }

  subscribe(room: Room, listener: LiveListener) {
    // A copy, so the same listener can join twice and leave once.
    const entry = { ...listener };
    const entries = this.rooms.get(room);
    if (entries) {
      entries.add(entry);
    } else {
      this.rooms.set(room, new Set([entry]));
      // Otherwise it joins once it is connected.
      if (this.socket?.connected) this.socket.emit('subscribe', room);
    }
    this.connect();

    return () => {
      const left = this.rooms.get(room);
      if (!left?.delete(entry) || left.size > 0) return;
      this.rooms.delete(room);
      if (this.socket?.connected) this.socket.emit('unsubscribe', room);
    };
  }

  /** Call it when the app goes to the background and when it comes back. */
  setActive(active: boolean) {
    if (active === this.active) return;
    this.active = active;
    this.returning = active;
    if (active) this.connect();
    else this.socket?.disconnect();
  }

  private connect() {
    if (!this.active || this.rooms.size === 0) return;
    this.socket ??= this.open();
    if (!this.socket.active) this.socket.connect();
  }

  private open() {
    const socket = this.createSocket();
    socket.on('connect', () => {
      // First, so the buses that the listeners ask for are not held back as offline.
      markOnline();
      this.returning = false;
      for (const room of this.rooms.keys()) socket.emit('subscribe', room);
      this.tell((listener) => listener.missed?.());
    });
    // Some networks block WebSockets. Opening the app still brings the newest buses then.
    socket.on('connect_error', () => {
      if (!this.returning) return;
      this.returning = false;
      this.tell((listener) => listener.missed?.());
    });
    for (const name of EVENTS) {
      socket.on(name, (payload: Parameters<ServerToClientEvents[typeof name]>[0]) =>
        this.tell((listener) =>
          (listener[name] as ((value: typeof payload) => void) | undefined)?.(payload),
        ),
      );
    }
    return socket;
  }

  private tell(call: (listener: LiveListener) => void) {
    // Copied, because a listener may leave its room.
    for (const listener of [...this.rooms.values()].flatMap((entries) => [...entries])) {
      call(listener);
    }
  }
}
