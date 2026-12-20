import type { RepeatingAlert } from '@devbus/shared';

/** Alerts for the same departure every week: the mock now, the REST API later. */
export interface AlertsService {
  /** The repeating part of GET /alerts */
  getRepeatingAlerts(): Promise<RepeatingAlert[]>;
  /** PATCH /alerts/{id} */
  setRepeatingAlertEnabled(id: string, enabled: boolean): Promise<void>;
}
