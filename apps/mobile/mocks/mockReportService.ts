import type { ReportService } from '../src/features/report/api/reportService';

import { liveBuses } from './liveBuses';

const ANSWER_MS = 300;

/** Remembers how full the bus is, so the live bus screen shows it. The rest is only accepted. */
export const mockReportService: ReportService = {
  async send({ tripId, fullness }) {
    await new Promise((resolve) => setTimeout(resolve, ANSWER_MS));
    const bus = liveBuses.find(({ id }) => tripId.startsWith(`${id}-`));
    if (bus && fullness) bus.fullness = fullness;
  },
};
