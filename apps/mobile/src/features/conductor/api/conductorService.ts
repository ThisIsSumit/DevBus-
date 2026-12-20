import type { ConductorVerifyBody, DutyDay } from '@devbus/shared';

/** Conductor mode: the mock now, the REST API later. */
export interface ConductorService {
  /** POST /conductor/verify. Rejects with ConductorError 'wrongPin' when the PIN is not right. */
  verify(body: ConductorVerifyBody): Promise<void>;
  /** GET /conductor/today */
  getToday(routeId: string): Promise<DutyDay>;
}

/** The errors the screen explains; anything else reads as a failed connection. */
export class ConductorError extends Error {
  constructor(readonly reason: 'wrongPin') {
    super(reason);
    this.name = 'ConductorError';
  }
}
