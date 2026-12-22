import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { Unmatched, useRouter } from 'expo-router';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  BottomSheet,
  type BottomSheetHandle,
  BusMarker,
  Button,
  Dialog,
  EtaText,
  FilterChip,
  IconButton,
  ListRow,
  LiveBadge,
  LowConfidenceBadge,
  RouteLine,
  RouteTimeline,
  ScheduledBadge,
  StatusPill,
  StopMarker,
  Switch,
  TabBar,
  type TabKey,
  type TimelineStop,
  Toast,
} from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { showArrival } from '@/features/alerts/arrival';
import { liveService } from '@/features/tracking/api';
import { UNA_ROUTE_ID } from '@/mocks/ids';
import { YOUR_STOP_ID } from '@/stores/mapSelection';
import { colors, fonts, radii, space, type } from '@/theme/tokens';

/** Development builds only; in production the route behaves as if it does not exist. */
export default function DevComponentsRoute() {
  return __DEV__ ? <ComponentGallery /> : <Unmatched />;
}

const CITIES = ['Near you', 'Una', 'Chandigarh'];
const ROUTE = 'M10 150 C70 130 90 70 150 66 S240 84 320 16';
const STOPS: TimelineStop[] = [
  { id: 'una', name: 'Una Bus Stand', state: 'passed', detail: '08:55' },
  { id: 'a', name: '[Stop on route]', state: 'passed', detail: '09:12' },
  { id: 'bus', name: 'Bus is here', state: 'current', detail: '38 km/h' },
  { id: 'b', name: '[Stop on route]', state: 'next', detail: '09:31' },
  { id: 'hamirpur', name: 'Hamirpur Bus Stand', state: 'yourStop', detail: '09:42' },
];
const noop = () => undefined;

/** As if an alert for 5 minutes before went off right now, for a bus on its way to your stop. */
async function demoArrival() {
  const buses = await liveService.getLiveBuses(UNA_ROUTE_ID).catch(() => []);
  const bus = buses.find(({ etas }) => etas[YOUR_STOP_ID]) ?? buses[0];
  showArrival({
    // Without a live bus the dialog shows as well, only without its chips.
    tripId: bus?.position.tripId ?? 'demo',
    routeId: UNA_ROUTE_ID,
    stopId: YOUR_STOP_ID,
    minutesBefore: 5,
    tellIfLate: true,
    time: Date.now() + 5 * 60_000,
    demo: true,
  });
}

function ComponentGallery() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const sheet = useRef<BottomSheetHandle>(null);
  const [city, setCity] = useState('Near you');
  const [lateAlert, setLateAlert] = useState(true);
  const [minutes, setMinutes] = useState(7);
  const [progress, setProgress] = useState(0.45);
  const [tab, setTab] = useState<TabKey>('map');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [toastOpen, setToastOpen] = useState(false);
  const hideToast = useCallback(() => setToastOpen(false), []);
  const closeDialog = () => setDialogOpen(false);

  return (
    <GestureHandlerRootView style={styles.screen}>
      <BottomSheetModalProvider>
        <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + space[6] }]}>
          <Text style={styles.title}>Components</Text>

          <Section name="Arrival alert">
            <Button
              label="Trigger arrival alert"
              size={54}
              onPress={() => {
                router.dismissTo('/home');
                void demoArrival();
              }}
            />
          </Section>

          <Section name="Button">
            <Button label="Send code" onPress={noop} />
            <Button label="I’m on this bus" size={54} iconLeft="bus" onPress={noop} />
            <Button label="Done" variant="dark" onPress={noop} />
            <DialogActions onPress={noop} />
            <View style={styles.row}>
              <Button label="Next" shape="pill" iconRight="arrowRight" onPress={noop} />
              <Button
                label="New alert"
                variant="dark"
                shape="pill"
                iconLeft="plus"
                compactLabel
                onPress={noop}
              />
            </View>
            <View style={styles.row}>
              <Button label="Share live" variant="saffron" size={44} shape="pill" onPress={noop} />
              <Button label="Small" size={44} onPress={noop} />
              <Button label="Disabled" size={44} disabled onPress={noop} />
            </View>
          </Section>

          <Section name="IconButton">
            <View style={[styles.row, styles.map]}>
              <IconButton icon="back" accessibilityLabel="Back" variant="surface" onPress={noop} />
              <IconButton
                icon="share"
                accessibilityLabel="Share"
                variant="surface"
                onPress={noop}
              />
              <IconButton
                icon="locate"
                accessibilityLabel="Centre on me"
                variant="outlined"
                size={48}
                color={colors.sky}
                onPress={noop}
              />
              <IconButton
                icon="search"
                accessibilityLabel="Search"
                variant="outlined"
                onPress={noop}
              />
              <IconButton icon="back" accessibilityLabel="Back, plain" onPress={noop} />
            </View>
          </Section>

          <Section name="Switch">
            <View style={styles.row}>
              <Switch
                value={lateAlert}
                onValueChange={setLateAlert}
                accessibilityLabel="Late alerts"
              />
              <Switch
                value={!lateAlert}
                onValueChange={(value) => setLateAlert(!value)}
                accessibilityLabel="Late alerts, inverted"
              />
            </View>
          </Section>

          <Section name="Chip">
            <View style={styles.row}>
              {CITIES.map((name) => (
                <FilterChip
                  key={name}
                  label={name}
                  selected={name === city}
                  onPress={() => setCity(name)}
                />
              ))}
            </View>
            <View style={styles.row}>
              <LiveBadge count={2} />
              <LiveBadge count={3} dot={false} />
              <LowConfidenceBadge label="LIVE · ~18 min" />
            </View>
            <View style={styles.row}>
              <ScheduledBadge />
              <ScheduledBadge time="09:50" />
            </View>
            <View style={styles.row}>
              <StatusPill status="onTime" />
              <StatusPill status="onTime" size="md" />
              <StatusPill status="done" />
              <StatusPill status="next" />
            </View>
          </Section>

          <Section name="ListRow and EtaText">
            <ListRow
              variant="card"
              icon="bus"
              tone="live"
              live
              title="From Una"
              subtitle="Live · 2 riders · on time"
              right={<EtaText variant="live" minutes={minutes} clock="09:42" />}
              onPress={() => setMinutes(minutes > 1 ? minutes - 1 : 12)}
            />
            <ListRow
              variant="card"
              icon="bus"
              tone="lowConfidence"
              title="From Dharamshala"
              subtitle="Live · 1 rider · low confidence"
              right={<EtaText variant="lowConfidence" minutes={18} clock="09:53" />}
              onPress={noop}
            />
            <ListRow
              variant="muted"
              icon="clock"
              tone="surface"
              title="To Chandigarh"
              subtitle="Scheduled · nobody sharing yet"
              right={<EtaText variant="scheduled" clock="09:50" />}
              onPress={noop}
            />
            <Text style={styles.note}>Tap the first card to roll its minutes.</Text>
            <ListRow
              icon="pin"
              title="Una Bus Stand"
              subtitle="Stop · 3 buses in the next hour"
              right={<LiveBadge count={2} />}
              onPress={noop}
            />
            <ListRow
              icon="route"
              title="Hamirpur → Una"
              subtitle="Next departure 10:05 · scheduled"
            />
          </Section>

          <Section name="BusMarker, StopMarker, RouteLine">
            <View style={styles.map}>
              <RouteLine
                d={ROUTE}
                width={330}
                height={170}
                progress={progress}
                stops={[0.15, 0.35, 0.75]}
              />
              <View style={styles.row}>
                <BusMarker accessibilityLabel="Bus from Una, 7 min away, live" />
                <BusMarker
                  lowConfidence
                  accessibilityLabel="Bus from Dharamshala, about 18 min away, low confidence"
                />
                <StopMarker label="You · Bus Stand" />
              </View>
            </View>
            <Button
              label="Move the bus"
              variant="secondary"
              size={44}
              onPress={() => setProgress(progress >= 0.9 ? 0.1 : progress + 0.2)}
            />
          </Section>

          <Section name="RouteTimeline">
            <RouteTimeline stops={STOPS} />
          </Section>

          <Section name="BottomSheet, Dialog, Toast">
            <Button label="Open sheet" size={54} onPress={() => sheet.current?.open()} />
            <Button
              label="Open dialog"
              size={54}
              variant="secondary"
              onPress={() => setDialogOpen(true)}
            />
            <Button
              label="Show toast"
              size={54}
              variant="dark"
              onPress={() => setToastOpen(true)}
            />
          </Section>
        </ScrollView>

        <TabBar active={tab} onSelect={setTab} />

        <BottomSheet
          ref={sheet}
          title="When should we buzz you?"
          subtitle="From Una · Hamirpur Bus Stand · arrives 09:42"
        >
          <View style={styles.sheetRow}>
            <View style={styles.grow}>
              <Text style={styles.item}>Also tell me if it’s late</Text>
              <Text style={styles.note}>When the bus is 10+ min behind</Text>
            </View>
            <Switch
              value={lateAlert}
              onValueChange={setLateAlert}
              accessibilityLabel="Also tell me if it’s late"
            />
          </View>
          <Button label="Set alert for 09:37" onPress={() => sheet.current?.close()} />
        </BottomSheet>

        <Dialog
          visible={dialogOpen}
          onClose={closeDialog}
          title="Your bus is 5 min away"
          message={
            <>
              Leave now to reach <Text style={styles.bold}>Hamirpur Bus Stand</Text> by 09:42.
            </>
          }
          media={<BusMarker size={48} accessibilityLabel="Live bus" />}
          actions={<DialogActions onPress={closeDialog} />}
        >
          <StatusPill status="onTime" size="md" />
        </Dialog>

        <Toast
          visible={toastOpen}
          onHide={hideToast}
          icon="bell"
          iconTone="live"
          title="Bus from Una"
          message="5 min from your stop"
        />
      </BottomSheetModalProvider>
    </GestureHandlerRootView>
  );
}

function DialogActions({ onPress }: { onPress: () => void }) {
  return (
    <View style={styles.actions}>
      <Button
        label="Snooze 2 min"
        variant="secondary"
        size={54}
        compactLabel
        onPress={onPress}
        style={styles.grow}
      />
      <Button label="Track bus" size={54} compactLabel onPress={onPress} style={styles.grow} />
    </View>
  );
}

function Section({ name, children }: { name: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.overline}>
        {name.toUpperCase()}
      </Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  content: { paddingHorizontal: space[4], paddingBottom: space[8], gap: space[8] },
  title: { ...type.title, color: colors.ink },
  section: { gap: space[3] },
  overline: { ...type.overline, color: colors.muted },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[3] },
  actions: { flex: 1, flexDirection: 'row', gap: 10 },
  grow: { flex: 1 },
  map: { padding: space[3], gap: space[4], borderRadius: radii.hero, backgroundColor: colors.mint },
  bold: { fontFamily: fonts.bold },
  item: { ...type.item, color: colors.ink },
  note: { ...type.meta, color: colors.muted },
  sheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    padding: space[4],
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
});
