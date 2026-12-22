import { AppState } from 'react-native';

import { createSocket } from '@/lib/socket';

import type { LiveService } from './liveService';
import { SocketLiveService } from './SocketLiveService';

const service = new SocketLiveService(createSocket);
// Android can start the app in the background, to go on sharing.
service.setActive(AppState.currentState !== 'background');
AppState.addEventListener('change', (state) => service.setActive(state !== 'background'));

type Simulated = typeof import('@/features/profiling/SimulatedLiveService');

/** Profiling builds drive ten made-up buses instead. Other builds leave that code out. */
export const liveService: LiveService =
  process.env.EXPO_PUBLIC_PROFILE === '1'
    ? // eslint-disable-next-line @typescript-eslint/no-require-imports
      new (require('@/features/profiling/SimulatedLiveService') as Simulated).SimulatedLiveService()
    : service;

export type { LiveListener, LiveService } from './liveService';
