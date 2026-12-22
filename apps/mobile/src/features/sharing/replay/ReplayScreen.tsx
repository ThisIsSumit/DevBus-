import type { Route } from '@devbus/shared';
import { File } from 'expo-file-system';
import { useRouter } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, FilterChip, Switch } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { useRoutes } from '@/features/tracking/hooks/useTransit';
import { minutesIntoDay } from '@/lib/time';
import { appTransit } from '@/mocks/appTransit';
import { departuresOf } from '@/mocks/departures';
import { UNA_ROUTE_ID } from '@/mocks/ids';
import { colors, minTouchTarget, space, type } from '@/theme/tokens';

import { isOffline, setOffline } from '../outbox';
import { useShare, useStuckPoints } from '../share';
import type { NewShare } from '../sharing';

import { atUsualSpeed, readGpx, type TrackPoint } from './gpx';
import { startReplay } from './player';
import { matchRoute, type Match } from './track';

const SPEEDS = [1, 10, 60];
const DAY_MINUTES = 24 * 60;
const NO_ROUTES: Route[] = [];

type Recording = { name: string; track: TrackPoint[] };

/** Plays a recorded trip through the same filter, queue and upload as the phone's own GPS. */
export function ReplayScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { data: routes = NO_ROUTES } = useRoutes();
  const [file, setFile] = useState<Recording>();
  const [speed, setSpeed] = useState(1);
  const [chosenDrop, setChosenDrop] = useState<string>();
  const [offline, setOfflineShown] = useState(isOffline);
  const [problem, setProblem] = useState<string>();
  const [starting, setStarting] = useState(false);

  const recording = useMemo(() => file ?? sampleTrip(routes), [file, routes]);
  const match = useMemo(
    () => recording && matchRoute(recording.track, routes),
    [recording, routes],
  );
  const stops = match ? stopsAhead(match) : [];
  const drop = stops.find(({ id }) => id === chosenDrop) ?? stops.at(-1);

  const choose = async () => {
    setProblem(undefined);
    try {
      // Android knows no type for GPX files, so every file can be chosen.
      const picked = await File.pickFileAsync();
      if (picked.canceled) return;
      const { result } = picked;
      setFile({ name: result.name, track: readGpx(await result.text()) });
      setChosenDrop(undefined);
    } catch (error) {
      setProblem(messageOf(error));
    }
  };

  const start = async () => {
    if (!recording || !match || !drop) return;
    setStarting(true);
    setProblem(undefined);
    try {
      const scheduledTripId = await departureNow(match);
      const trip = { busId: 'replay', scheduledTripId, ...match, dropStopId: drop.id };
      const failed = await startReplay(trip, recording.track, speed);
      if (failed === 'signedOut') setProblem('Sign in first: the points go to the real API.');
      else if (failed) setProblem(`Could not start: ${failed}`);
      else router.push({ pathname: '/share/[tripId]', params: { tripId: 'replay' } });
    } catch (error) {
      setProblem(messageOf(error));
    } finally {
      setStarting(false);
    }
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + space[6], paddingBottom: insets.bottom + space[6] },
      ]}
    >
      <Text accessibilityRole="header" style={styles.title}>
        Replay a trip
      </Text>
      <Text style={styles.note}>
        The points go through the same filter, queue and upload as real ones, and to the real API.
        It plays only while the app is open.
      </Text>

      <Section title="Trip">
        <Text style={styles.value}>{recording?.name ?? 'Waiting for the routes of the API…'}</Text>
        {match ? (
          <Text style={styles.note}>
            {match.route.nameEn}, {match.direction}. On average {Math.round(match.off)} m from its
            road.
          </Text>
        ) : null}
        <Button label="Choose a GPX file" variant="secondary" size={44} onPress={choose} />
      </Section>

      <Section title="Get off at">
        <View style={styles.chips}>
          {stops.map(({ id, nameEn }) => (
            <FilterChip
              key={id}
              label={nameEn}
              selected={id === drop?.id}
              onPress={() => setChosenDrop(id)}
            />
          ))}
        </View>
      </Section>

      <Section title="Speed">
        <View style={styles.chips}>
          {SPEEDS.map((value) => (
            <FilterChip
              key={value}
              label={`${value}×`}
              selected={value === speed}
              onPress={() => setSpeed(value)}
            />
          ))}
        </View>
        {speed > 1 ? (
          <Text style={styles.note}>
            Only for trying out the upload. To keep the bus below 90 km/h its points get times from
            the past, so the bus does not show on the map.
          </Text>
        ) : null}
      </Section>

      <View style={styles.row}>
        <Text style={styles.value}>No network for points</Text>
        <Switch
          accessibilityLabel="No network for points"
          value={offline}
          onValueChange={(next) => {
            setOffline(next);
            setOfflineShown(next);
          }}
        />
      </View>

      <Button
        label={starting ? 'Starting…' : 'Start the replay'}
        disabled={starting || !drop}
        onPress={start}
      />
      {problem ? (
        <Text accessibilityRole="alert" style={styles.problem}>
          {problem}
        </Text>
      ) : null}
      <Status />
    </ScrollView>
  );
}

function Status() {
  const share = useShare();
  const stuck = useStuckPoints();
  if (!share?.replay) return null;
  const state = share.ended ? `Ended: ${share.ended.reason}` : share.paused ? 'Paused' : 'Playing';
  return (
    <Text accessibilityLiveRegion="polite" style={styles.note}>
      {state}. {stuck} points waiting for the network. Trip {share.tripId}
    </Text>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.heading}>{title}</Text>
      {children}
    </View>
  );
}

function sampleTrip(routes: Route[]): Recording | undefined {
  const route = routes.find(({ id }) => id === UNA_ROUTE_ID) ?? routes[0];
  return route && { name: `Sample: ${route.nameEn}`, track: atUsualSpeed(route.shape) };
}

/** Without the stop where the bus sets off. */
const stopsAhead = ({ route, direction }: Match) =>
  (direction === 'outbound' ? route.stops : [...route.stops].reverse()).slice(1);

/** The server lets nobody on a bus that is not in the timetable, so take the closest departure. */
async function departureNow({ route, direction }: Match): Promise<NewShare['scheduledTripId']> {
  const now = minutesIntoDay(Date.now());
  const gap = (clock: string) => {
    const [hours = 0, minutes = 0] = clock.split(':').map(Number);
    const apart = Math.abs(hours * 60 + minutes - now);
    return Math.min(apart, DAY_MINUTES - apart);
  };
  const departures = await departuresOf(appTransit, route);
  const [closest] = departures
    .filter((departure) => departure.direction === direction)
    .sort((a, b) => gap(a.departTime) - gap(b.departTime));
  if (!closest) throw new Error('The timetable has no bus in this direction');
  return closest.id;
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  content: { gap: space[5], paddingHorizontal: space[5] },
  title: { ...type.headline, color: colors.ink },
  note: { ...type.label, color: colors.muted },
  heading: { ...type.item, color: colors.ink },
  value: { ...type.message, flexShrink: 1, color: colors.ink },
  section: { gap: space[2] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  row: {
    minHeight: minTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[3],
  },
  problem: { ...type.label, color: colors.signalText },
});
