import { AppState } from 'react-native';

import { createSocket } from '@/lib/socket';

import type { LiveService } from './liveService';
import { SocketLiveService } from './SocketLiveService';

const service = new SocketLiveService(createSocket);
// Android can start the app in the background, to go on sharing.
service.setActive(AppState.currentState !== 'background');
AppState.addEventListener('change', (state) => service.setActive(state !== 'background'));

export const liveService: LiveService = service;

export type { LiveListener, LiveService } from './liveService';
