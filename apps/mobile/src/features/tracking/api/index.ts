import { appTransit } from '@/mocks/appTransit';
import { MockLiveService } from '@/mocks/MockLiveService';
import { mockStart } from '@/mocks/mockStart';

import type { LiveService } from './liveService';

/** Phase 5: assign the Socket.IO client here. */
export const liveService: LiveService = new MockLiveService(appTransit, mockStart());

export type { LiveListener, LiveService } from './liveService';
