import type { AlertBody } from '@devbus/shared';

import { notBuilt } from '../../errors';

/** Saves an alert. */
export async function createAlert(_userId: string, _body: AlertBody) {
  return notBuilt();
}

/** Deletes one of the user’s own alerts. */
export async function deleteAlert(_userId: string, _alertId: string) {
  return notBuilt();
}
