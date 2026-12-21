import { z } from 'zod';

import { signedInApi } from '../../../lib/api';
import { getSession } from '../../../lib/session';

/** Tells the server this live bus is open: the riders sharing it count the people they helped. */
export async function sendView(tripId: string) {
  // Guests count too, but cannot be told apart.
  if (!(await getSession())) return;
  await signedInApi(`/v1/trips/${tripId}/views`, z.void(), { method: 'POST' });
}
