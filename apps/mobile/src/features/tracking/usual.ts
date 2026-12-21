import type { TFunction } from 'i18next';

/** A run of the timetable this much late or early says so. Less is no news. */
const WORTH_SAYING_S = 2 * 60;

/** "usually 6 min late", "usually 3 min early", or undefined when it usually keeps to time. */
export function usualNote(t: TFunction, delayS: number | null | undefined) {
  if (delayS === null || delayS === undefined || Math.abs(delayS) < WORTH_SAYING_S)
    return undefined;
  const n = Math.round(Math.abs(delayS) / 60);
  return t(delayS > 0 ? 'usual.late' : 'usual.early', { n });
}
