import type { DutyDay, Route } from '@devbus/shared';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { CountUp, Stagger } from '@/components/motion';
import { StateMessage } from '@/components/ui/StateMessage';
import { Text } from '@/components/ui/Text';
import { TextLink } from '@/features/auth/components/TextLink';
import { typeFor } from '@/theme/hindi';
import { colors, space, type } from '@/theme/tokens';

import { useToday } from '../hooks/useToday';
import type { DutyProblem } from '../onDuty';

import { DutyBones } from './DutyBones';
import { DutyCard } from './DutyCard';
import { DutyTile, dutyNumber } from './DutyTile';
import { DutyTripRow } from './DutyTripRow';

type DutyPanelProps = {
  route: Route;
  onDuty: boolean;
  onChange: (onDuty: boolean) => void;
  onVerifyAgain: () => void;
  /** Why duty did not go on. Those of consent and permission have screens of their own. */
  problem?: Exclude<DutyProblem, 'noConsent' | 'notAllowed'>;
};

export function DutyPanel({ route, onDuty, onChange, onVerifyAgain, problem }: DutyPanelProps) {
  const { t } = useTranslation();
  const { data, isError, refetch } = useToday(route.id);
  const again = t('conductor.again');
  const why = problem && `${t(`share.problem.${problem}`)}. ${t(`share.problem.${problem}Detail`)}`;

  return (
    <View>
      <DutyCard onDuty={onDuty} onChange={onChange} />
      {why ? (
        <Text
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={[typeFor(type.message, why), styles.soft, styles.problem]}
        >
          {why}
        </Text>
      ) : null}
      {data ? (
        <Today day={data} route={route} onDuty={onDuty} />
      ) : isError ? (
        <StateMessage
          icon="bus"
          tone="problem"
          title={t('conductor.failedTitle')}
          detail={t('state.checkConnection')}
          action={{ label: t('bus.retry'), onPress: () => void refetch() }}
          style={styles.failed}
        />
      ) : (
        <DutyBones />
      )}
      <View style={styles.again}>
        <TextLink label={again} onPress={onVerifyAgain} style={typeFor(type.buttonSmall, again)} />
      </View>
    </View>
  );
}

type TodayProps = { day: DutyDay; route: Route; onDuty: boolean };

/** A short, fixed list: one shift is a handful of trips. */
function Today({ day: { peopleToday, trips }, route, onDuty }: TodayProps) {
  const { t } = useTranslation();
  const done = trips.filter(({ status }) => status === 'done').length;
  const people = t('conductor.people');
  const tripsDone = t('conductor.tripsDone');
  const heading = t('conductor.trips');

  return (
    <>
      <View style={styles.tiles}>
        <DutyTile label={people} accessibilityLabel={`${peopleToday} ${people}`}>
          <CountUp value={peopleToday} style={dutyNumber} />
        </DutyTile>
        <DutyTile
          label={tripsDone}
          accessibilityLabel={t('conductor.tripsDoneLabel', { done, all: trips.length })}
        >
          <Text style={dutyNumber}>{`${done} / ${trips.length}`}</Text>
        </DutyTile>
      </View>
      <Text accessibilityRole="header" style={[typeFor(type.overline, heading), styles.heading]}>
        {heading.toUpperCase()}
      </Text>
      <Stagger style={styles.trips}>
        {trips.map((trip) => (
          <DutyTripRow key={trip.scheduledTripId} trip={trip} route={route} onDuty={onDuty} />
        ))}
      </Stagger>
    </>
  );
}

const styles = StyleSheet.create({
  soft: { color: colors.soft },
  tiles: { flexDirection: 'row', gap: 10, marginTop: 14 },
  heading: { marginTop: 18, marginBottom: 15, color: colors.muted },
  trips: { gap: 14 },
  failed: { marginTop: space[6] },
  problem: { marginTop: space[3] },
  again: { alignItems: 'center', marginTop: 27 },
});
