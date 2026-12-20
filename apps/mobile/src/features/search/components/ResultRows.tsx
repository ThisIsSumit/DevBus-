import { useTranslation } from 'react-i18next';

import { ListRow, LiveBadge } from '@/components/ui';
import { useLanguage } from '@/i18n';
import { formatClock, indiaDate, minutesUntil } from '@/lib/time';

import type { StopResult, TripResult } from '../hooks/useSearchResults';
import { townsOf } from '../match';

type StopRowProps = { result: StopResult; onPress: () => void };

export function StopRow({ result, onPress }: StopRowProps) {
  const { t } = useTranslation();
  const hindi = useLanguage() === 'hi';
  const { stop, distance, live, buses } = result;

  // Near you, the distance matters more than the name in the other language.
  const start =
    distance === undefined ? (hindi ? stop.nameEn : stop.nameHi) : distanceText(distance);
  return (
    <ListRow
      icon="pin"
      title={hindi ? stop.nameHi : stop.nameEn}
      subtitle={buses === undefined ? [start] : [start, busesText(buses)]}
      right={live > 0 ? <LiveBadge count={live} /> : undefined}
      onPress={onPress}
    />
  );

  function busesText(n: number) {
    if (n === 0) return t('search.noBuses');
    return n === 1 ? t('search.oneBus') : t('search.buses', { n });
  }

  function distanceText(metres: number) {
    if (metres < 1000) return t('search.metres', { n: Math.max(10, Math.round(metres / 10) * 10) });
    const km = metres / 1000;
    return t('search.kilometres', { n: km < 10 ? km.toFixed(1) : Math.round(km) });
  }
}

type TripRowProps = { result: TripResult; now: number; onPress: () => void };

export function TripRow({ result, now, onPress }: TripRowProps) {
  const { t } = useTranslation();
  const language = useLanguage();
  const [from, to] = townsOf(result);

  return (
    <ListRow
      icon="route"
      title={t('home.through', { from: from?.[language], to: to?.[language] })}
      subtitle={nextText()}
      right={result.live > 0 ? <LiveBadge count={result.live} /> : undefined}
      onPress={onPress}
    />
  );

  function nextText() {
    const { next, loading } = result;
    if (!next) return loading ? ' ' : t('home.none');
    if (next.kind === 'live') {
      const minutes = minutesUntil(next.time, now);
      return t('search.liveNext', { minutes: next.lowConfidence ? `~${minutes}` : minutes });
    }
    const today = indiaDate(next.time) === indiaDate(now);
    const time = formatClock(next.time);
    return t(next.atStart ? 'search.departure' : 'search.arrival', {
      clock: today ? time : t('search.tomorrow', { clock: time }),
    });
  }
}
