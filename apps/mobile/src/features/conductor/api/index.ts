import { mockConductorService } from '@/mocks/mockConductorService';

import type { ConductorService } from './conductorService';

export const conductorService: ConductorService = mockConductorService;

export { ConductorError } from './conductorService';
