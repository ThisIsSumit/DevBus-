import type { AlertBody, DeviceBody, RepeatingAlert, SnoozeBody, StopAlert } from '@devbus/shared';

/**
 * The rider's alerts on the server, so a push comes while the app is closed. For a guest there are
 * none: reads give nothing and changes are skipped, and the phone's own alarms do the telling.
 */
export interface AlertsService {
  /** The repeating part of GET /alerts */
  getRepeatingAlerts(): Promise<RepeatingAlert[]>;
  /** PATCH /alerts/{id} */
  setRepeatingAlertEnabled(id: string, enabled: boolean): Promise<void>;
  /** POST /alerts. Undefined for a guest. */
  saveAlert(body: AlertBody): Promise<StopAlert | undefined>;
  /** POST /alerts/{id}/snooze */
  snoozeAlert(id: string, body: SnoozeBody): Promise<void>;
  /** DELETE /alerts/{id} */
  deleteAlert(id: string): Promise<void>;
  /** POST /devices. False for a guest. */
  registerDevice(body: DeviceBody): Promise<boolean>;
}
