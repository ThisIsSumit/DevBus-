import type { ConductorVerifyBody, DutyDay } from '@devbus/shared';

/** Conductor mode. */
export interface ConductorService {
  /**
   * POST /conductor/verify. Rejects with ConductorError 'wrongPin' when the PIN is not right, and
   * 'tooMany' after too many wrong ones.
   */
  verify(body: ConductorVerifyBody): Promise<void>;
  /** GET /conductor/today: the departures of the route the conductor verified with. */
  getToday(routeId: string): Promise<DutyDay>;
}

/** The errors the screen explains; anything else reads as a failed connection. */
export class ConductorError extends Error {
  constructor(readonly reason: 'wrongPin' | 'tooMany') {
    super(reason);
    this.name = 'ConductorError';
  }
}
