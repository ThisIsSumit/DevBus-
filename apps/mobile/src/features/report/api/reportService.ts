import type { ReportBody, ReportResult } from '@devbus/shared';

/** Riders telling what is wrong with a bus. */
export interface ReportService {
  /** POST /reports: how many people waiting ahead it reaches, and whether the bus is cancelled. */
  send(report: ReportBody): Promise<ReportResult>;
}
