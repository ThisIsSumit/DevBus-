import { apiConductorService } from './apiConductorService';
import type { ConductorService } from './conductorService';

export const conductorService: ConductorService = apiConductorService;

export { ConductorError } from './conductorService';
