import { alertList, stopAlert } from '@devbus/shared';
import { z } from 'zod';

import { signedInApi } from '../../../lib/api';
import { getSession } from '../../../lib/session';

import type { AlertsService } from './alertsService';

const signedIn = async () => Boolean(await getSession());

export const apiAlertsService: AlertsService = {
  async getRepeatingAlerts() {
    if (!(await signedIn())) return [];
    const { alerts } = await signedInApi('/v1/alerts', alertList);
    return alerts.flatMap((alert) => (alert.kind === 'repeating' ? [alert] : []));
  },

  async setRepeatingAlertEnabled(id, enabled) {
    if (!(await signedIn())) return;
    await signedInApi(`/v1/alerts/${id}`, z.unknown(), { method: 'PATCH', body: { enabled } });
  },

  async saveAlert(body) {
    if (!(await signedIn())) return undefined;
    return signedInApi('/v1/alerts', stopAlert, { body });
  },

  async snoozeAlert(id, body) {
    if (!(await signedIn())) return;
    await signedInApi(`/v1/alerts/${id}/snooze`, z.unknown(), { body });
  },

  async deleteAlert(id) {
    if (!(await signedIn())) return;
    await signedInApi(`/v1/alerts/${id}`, z.void(), { method: 'DELETE' });
  },

  async registerDevice(body) {
    if (!(await signedIn())) return false;
    await signedInApi('/v1/devices', z.void(), { body });
    return true;
  },
};
