import type { ReportService } from '../src/features/report/api/reportService';

import { liveBuses } from './liveBuses';

const ANSWER_MS = 300;
/** As if a few people had alerts at the stops ahead. */
const WAITING_AHEAD = 3;

/** Remembers how full the bus is and whether it broke down, so the live bus screen shows it. */
export const mockReportService: ReportService = {
  async send({ tripId, type, fullness }) {
    await new Promise((resolve) => setTimeout(resolve, ANSWER_MS));
    const bus = liveBuses.find(({ id }) => tripId.startsWith(`${id}-`));
    if (bus && type === 'crowded') bus.fullness = fullness;
    if (bus && type === 'breakdown') bus.breakdown = true;
    return { waitingAhead: WAITING_AHEAD, cancelled: false };
  },
};
