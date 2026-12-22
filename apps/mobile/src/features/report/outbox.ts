import type { ReportBody, ReportResult } from '@devbus/shared';
import { openDatabaseSync } from 'expo-sqlite';

import { isNetworkError, isOnline } from '../../lib/connectivity';

import { reportService } from './api';
import { createReportQueue, createReportSender } from './queue';

function open() {
  const queue = createReportQueue(openDatabaseSync('reports.db'));
  return { queue, sender: createReportSender(queue, reportService.send) };
}

let opened: ReturnType<typeof open> | undefined;
const outbox = () => (opened ??= open());

/**
 * Sends a report, or keeps it for when the phone is back online: then the answer is undefined, as
 * nobody can say yet whom it reaches.
 */
export async function sendReport(report: ReportBody): Promise<ReportResult | undefined> {
  if (isOnline()) {
    try {
      return await reportService.send(report);
    } catch (error) {
      if (!isNetworkError(error)) throw error;
    }
  }
  outbox().queue.add(report, Date.now());
  return undefined;
}

/** Drops the reports still waiting, when the account is deleted. */
export const forgetWaitingReports = () => outbox().queue.clear();

/** Sends the reports that waited for a network. Answers with how many went out. */
export const sendWaitingReports = () => outbox().sender.flush();
