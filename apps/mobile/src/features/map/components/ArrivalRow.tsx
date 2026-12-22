import type { LiveBus } from '@devbus/shared';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { View, type HostInstance } from 'react-native';

import { EtaText, ListRow } from '@/components/ui';
import { reportBadges } from '@/features/report/badges';
import { setCardOrigin } from '@/features/bus/cardOrigin';
import { canBoard } from '@/features/sharing/board';
import { isLowConfidence, type Arrival } from '@/features/tracking/arrivals';
import { minutesSilent } from '@/features/tracking/silence';
import { usualNote } from '@/features/tracking/usual';
import { formatClock, indiaDate, minutesUntil } from '@/lib/time';

import { useHeadingText } from '../hooks/useHeadingText';

type ArrivalRowProps = {
  arrival: Arrival;
  now: number;
  onPressBus: (bus: LiveBus) => void;
  /** A bus of the timetable that the rider may be on. */
  onPressScheduled: (arrival: Arrival) => void;
};

export function ArrivalRow({ arrival, now, onPressBus, onPressScheduled }: ArrivalRowProps) {
  const { t } = useTranslation();
  const headingText = useHeadingText();
  const { time, bus } = arrival;
  const title = headingText(arrival.heading);
  const clock = formatClock(time);
  const row = useRef<HostInstance>(null);

  if (!bus) {
    const today = indiaDate(time) === indiaDate(now);
    // The big time is when it usually comes; the timetable's own time goes with the note.
    const usual = usualNote(t, arrival.usualDelayS);
    const subtitle = usual
      ? t(today ? 'home.usual' : 'home.usualTomorrow', {
          clock: formatClock(arrival.timetableTime ?? time),
          usual,
        })
      : t(today ? 'home.scheduled' : 'home.tomorrow');
    return (
      <ListRow
        variant="muted"
        icon="clock"
        tone="surface"
        title={title}
        subtitle={subtitle}
        right={<EtaText variant="scheduled" clock={clock} />}
        // Nobody shares it yet: whoever is on it can be the first.
        onPress={canBoard(arrival, now) ? () => onPressScheduled(arrival) : undefined}
      />
    );
  }

  const { sharers, updatedAt } = bus.position;
  // The live bus card grows out of this row: see RisingCard.
  const open = () => {
    const box = row.current;
    if (!box) return onPressBus(bus);
    box.measureInWindow((x, y, width, height) => {
      setCardOrigin({ x, y, width, height });
      onPressBus(bus);
    });
  };
  const silent = minutesSilent(updatedAt, now);
  const low = isLowConfidence(bus) || silent > 0;
  return (
    <View ref={row} collapsable={false}>
      <ListRow
        variant="card"
        icon="bus"
        tone={low ? 'lowConfidence' : 'live'}
        live={!low}
        title={title}
        subtitle={
          silent > 0
            ? t('bus.stale', { n: silent })
            : t('home.live', {
                riders: sharers === 1 ? t('home.oneRider') : t('home.riders', { n: sharers }),
                state: low
                  ? t('home.lowConfidence')
                  : t(bus.status === 'delayed' ? 'home.late' : 'home.onTime'),
              })
        }
        notes={reportBadges(t, bus).map(({ kind, label }) => ({
          label,
          alert: kind === 'breakdown',
        }))}
        right={
          <EtaText
            // The list reuses rows: a new bus must not roll on from the last one's minutes.
            key={arrival.key}
            variant={low ? 'lowConfidence' : 'live'}
            minutes={minutesUntil(time, now)}
            clock={clock}
          />
        }
        onPress={open}
      />
    </View>
  );
}
