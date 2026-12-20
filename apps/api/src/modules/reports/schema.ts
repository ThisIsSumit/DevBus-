import { reportType } from '@devbus/shared';
import { z } from 'zod';

export const reportBody = z.object({ tripId: z.uuid(), type: reportType });
export type ReportBody = z.infer<typeof reportBody>;
