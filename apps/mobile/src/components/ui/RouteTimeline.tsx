import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { PulseRing } from '@/components/motion';
import { typeFor } from '@/theme/hindi';
import { colors, radii, space, type } from '@/theme/tokens';

import { Text } from './Text';

export type TimelineStop = {
  id: string;
  /** Stop name, or "Bus is here" for the current row. */
  name: string;
  state: 'passed' | 'current' | 'next' | 'yourStop';
  /** "09:42", or the speed on the current row: "38 km/h". */
  detail: string;
};

export function RouteTimeline({ stops }: { stops: readonly TimelineStop[] }) {
  const { t } = useTranslation();
  const yours = t('timeline.yourStop');
  return (
    <View>
      {stops.map(({ id, name, state, detail }) => (
        <View
          key={id}
          accessible
          accessibilityLabel={`${name}, ${detail}, ${t(`timeline.${state}`)}`}
          style={styles.row}
        >
          <View style={styles.markerColumn}>
            <StopDot state={state} />
          </View>
          <Text style={[typeFor(nameTypes[state], name), styles.name, nameColors[state]]}>
            {name}
            {state === 'yourStop' ? (
              <Text style={[typeFor(type.count, yours), styles.yourStop]}> · {yours}</Text>
            ) : null}
          </Text>
          <Text style={[typeFor(detailTypes[state], detail), detailColors[state]]}>{detail}</Text>
        </View>
      ))}
    </View>
  );
}

function StopDot({ state }: { state: TimelineStop['state'] }) {
  switch (state) {
    case 'passed':
      return <View style={styles.passed} />;
    case 'current':
      return (
        <PulseRing color={colors.saffron} size={16}>
          <View style={styles.current} />
        </PulseRing>
      );
    case 'next':
      return <View style={styles.next} />;
    case 'yourStop':
      return (
        <View style={styles.yoursRing}>
          <View style={styles.yours} />
        </View>
      );
  }
}

const styles = StyleSheet.create({
  row: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: space[3] },
  markerColumn: { width: 22, marginLeft: -2, alignItems: 'center' },
  name: { flex: 1, paddingTop: 1 },
  yourStop: { color: colors.skyText },
  passed: { width: 12, height: 12, borderRadius: radii.pill, backgroundColor: colors.routePassed },
  current: {
    width: 16,
    height: 16,
    borderWidth: 3,
    borderColor: colors.surface,
    borderRadius: radii.pill,
    backgroundColor: colors.saffron,
  },
  next: {
    width: 12,
    height: 12,
    borderWidth: 3,
    borderColor: colors.pine,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
  },
  yoursRing: {
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.sky,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
  },
  yours: { width: 12, height: 12, borderRadius: radii.pill, backgroundColor: colors.sky },
});

const nameTypes = {
  passed: type.stop,
  current: type.stopCurrent,
  next: type.stop,
  yourStop: type.stopYours,
} as const;

const nameColors = StyleSheet.create({
  passed: { color: colors.muted },
  current: { color: colors.ink },
  next: { color: colors.ink },
  yourStop: { color: colors.ink },
});

const detailTypes = {
  passed: type.stopTime,
  current: type.link,
  next: type.stopTime,
  yourStop: type.stopTimeYours,
} as const;

const detailColors = StyleSheet.create({
  passed: { color: colors.muted },
  current: { color: colors.liveText },
  next: { color: colors.ink },
  yourStop: { color: colors.ink },
});
