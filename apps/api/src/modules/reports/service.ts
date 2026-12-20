import { notBuilt } from '../../errors';
import type { ReportBody } from './schema';

/** Crowded, breakdown, cancelled or wrong bus. */
export async function createReport(_userId: string, _body: ReportBody) {
  return notBuilt();
}
