import { mockSharingService } from '@/mocks/mockSharingService';

import type { SharingService } from './sharingService';

export const sharingService: SharingService = mockSharingService;

export type { SharingService, SharingStatus } from './sharingService';
