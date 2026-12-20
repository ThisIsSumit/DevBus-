import { notBuilt } from '../../errors';
import type { AlertBody } from './schema';

/** Saves an alert. */
export async function createAlert(_userId: string, _body: AlertBody) {
  return notBuilt();
}

/** Deletes one of the user’s own alerts. */
export async function deleteAlert(_userId: string, _alertId: string) {
  return notBuilt();
}
