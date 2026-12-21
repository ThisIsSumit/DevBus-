import { reportResult } from '@devbus/shared';

import { signedInApi } from '../../../lib/api';

import type { ReportService } from './reportService';

export const apiReportService: ReportService = {
  send: (body) => signedInApi('/v1/reports', reportResult, { body }),
};
