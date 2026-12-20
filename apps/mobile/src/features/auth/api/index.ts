import type { AuthService } from './authService';
import { mockAuthService } from './mockAuthService';

/** Phase 4: assign the real API client here. */
export const authService: AuthService = mockAuthService;

export { AuthError } from './authService';
