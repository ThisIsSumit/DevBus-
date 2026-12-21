import type { AlertsService } from '../src/features/alerts/api/alertsService';
import { storage } from '../src/lib/mmkv';

import { repeatingAlerts } from './alerts';

const key = (id: string) => `mockAlertEnabled.${id}`;

export const mockAlertsService: AlertsService = {
  async getRepeatingAlerts() {
    return repeatingAlerts.map((alert) => ({
      ...alert,
      enabled: storage.getBoolean(key(alert.id)) ?? alert.enabled,
    }));
  },
  async setRepeatingAlertEnabled(id, enabled) {
    storage.set(key(id), enabled);
  },
  // Like a guest: the phone's own alarms tell.
  async saveAlert() {
    return undefined;
  },
  async snoozeAlert() {},
  async deleteAlert() {},
  async registerDevice() {
    return false;
  },
};
