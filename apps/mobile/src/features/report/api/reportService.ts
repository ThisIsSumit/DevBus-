import type { ReportBody } from '@devbus/shared';

/** Riders telling what is wrong with a bus: the mock now, the REST API later. */
export interface ReportService {
  /** POST /reports */
  send(report: ReportBody): Promise<void>;
}
