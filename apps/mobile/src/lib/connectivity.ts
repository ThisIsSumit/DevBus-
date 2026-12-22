import { onlineManager } from '@tanstack/react-query';
import { create } from 'zustand';

/**
 * Whether the phone reaches the DevBus server: a request that got no answer at all says no, any
 * answer says yes. Not what Android thinks of the network: in the hills a phone can show bars and
 * still reach nothing.
 */
export const useConnectivity = create<{ online: boolean }>(() => ({ online: true }));

export const isOnline = () => useConnectivity.getState().online;

export function markOnline() {
  if (!isOnline()) useConnectivity.setState({ online: true });
}

export function markOffline() {
  if (isOnline()) useConnectivity.setState({ online: false });
}

/**
 * What fetch throws when no server answered: a TypeError in airplane mode, an AbortError when the
 * request ran out of time. Neither is the server saying no.
 */
export const isNetworkError = (error: unknown) =>
  error instanceof TypeError || (error instanceof Error && error.name === 'AbortError');

// Offline, queries wait instead of failing, and those on screen ask again once it is back.
onlineManager.setEventListener((setOnline) =>
  useConnectivity.subscribe(({ online }) => setOnline(online)),
);
