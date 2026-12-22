import { z } from 'zod';

import { signedInApi } from '../../../lib/api';

export const privacyService = {
  /** Everything the server keeps about the rider. Saved as it comes, so any shape will do. */
  exportData: () => signedInApi('/v1/me/export', z.record(z.string(), z.unknown())),
  deleteAccount: () => signedInApi('/v1/me', z.void(), { method: 'DELETE' }),
};
