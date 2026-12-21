import type { Impact } from '@devbus/shared';

/** What the rider has done for others. */
export interface ImpactService {
  /** GET /me/impact */
  getImpact(): Promise<Impact>;
}
