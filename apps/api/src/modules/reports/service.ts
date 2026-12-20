import type { ReportBody } from '@devbus/shared';

import { notBuilt } from '../../errors';

/** Crowded, breakdown, cancelled or wrong bus. */
export async function createReport(_userId: string, _body: ReportBody) {
  return notBuilt();
}
