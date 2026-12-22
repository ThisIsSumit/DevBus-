import type { ReportResult, ReportType } from '@devbus/shared';
import type { TFunction } from 'i18next';

/** The thank-you for a report that waits for a network: nobody can say yet whom it reaches. */
export function laterMessage(t: TFunction, type: ReportType) {
  // The phone stopped sharing that bus at once.
  return type === 'wrong_bus' ? t('report.thanksWrongBus') : t('report.thanksLater');
}

/** What the thank-you says: who the report reaches, by how many people wait for the bus ahead. */
export function thanksMessage(
  t: TFunction,
  type: ReportType,
  /** What people waiting see: "Crowded · Standing". */
  label: string,
  { waitingAhead: n, cancelled }: ReportResult,
) {
  if (type === 'wrong_bus') return t('report.thanksWrongBus');
  if (type === 'cancelled') {
    if (!cancelled) return t('report.thanksCancelledPending');
    if (n === 0) return t('report.thanksCancelled');
    return n === 1
      ? t('report.thanksCancelledWaitingOne')
      : t('report.thanksCancelledWaiting', { n });
  }
  if (n === 0) return t('report.thanksDetail', { label });
  return n === 1
    ? t('report.thanksWaitingOne', { label })
    : t('report.thanksWaiting', { n, label });
}
