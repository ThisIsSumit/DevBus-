import type { Language } from '../../i18n';
import { formatClock, indiaDate } from '../../lib/time';

/** "17 Jan 2026, 9:42 am", India time, in the app's language. */
export function formatDay(time: number, language: Language) {
  try {
    return new Intl.DateTimeFormat(language === 'hi' ? 'hi-IN' : 'en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Kolkata',
    }).format(time);
  } catch {
    // A phone without the locale data still shows the day.
    return `${indiaDate(time)}, ${formatClock(time)}`;
  }
}
