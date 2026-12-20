import type { Impact } from '@devbus/shared';

/** What the rider has done for others: the mock now, the REST API later. */
export interface ImpactService {
  /** GET /me/impact */
  getImpact(): Promise<Impact>;
}
