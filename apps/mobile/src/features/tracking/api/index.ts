import { MockLiveService } from '@/mocks/MockLiveService';
import { mockStart } from '@/mocks/mockStart';
import { mockTransitService } from '@/mocks/mockTransitService';

import type { LiveService } from './liveService';
import type { TransitService } from './transitService';

/** Phase 4: assign the Socket.IO client and the real API client here. */
export const liveService: LiveService = new MockLiveService(mockStart());
export const transitService: TransitService = mockTransitService;

export type { LiveListener, LiveService } from './liveService';
