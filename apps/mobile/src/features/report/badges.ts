import type { LiveBus } from '@devbus/shared';
import type { TFunction } from 'i18next';

export type ReportBadge = {
  kind: 'crowded' | 'breakdown';
  /** "Crowded · Standing", "Breakdown reported". */
  label: string;
};

/**
 * What riders told about a bus that people waiting for it should know. A bus with seats free is
 * no news: the live bus screen says so in its own chip.
 */
export function reportBadges(
  t: TFunction,
  { fullness, breakdown }: Pick<LiveBus, 'fullness' | 'breakdown'>,
): ReportBadge[] {
  const badges: ReportBadge[] = [];
  if (fullness === 'standing' || fullness === 'packed') {
    const label = `${t('report.type.crowded')} · ${t(`report.fullness.${fullness}`)}`;
    badges.push({ kind: 'crowded', label });
  }
  if (breakdown) badges.push({ kind: 'breakdown', label: t('report.badge.breakdown') });
  return badges;
}
