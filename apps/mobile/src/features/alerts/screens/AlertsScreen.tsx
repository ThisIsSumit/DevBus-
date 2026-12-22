import type { RepeatingAlert, Route } from '@devbus/shared';
import { FlashList } from '@shopify/flash-list';
import { useIsFocused, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PopIn } from '@/components/motion';
import { Button, Toast, type BottomSheetHandle } from '@/components/ui';
import { refreshControl } from '@/components/ui/refreshControl';
import { Text } from '@/components/ui/Text';
import { useHeadingText } from '@/features/map/hooks/useHeadingText';
import type { Arrival } from '@/features/tracking/arrivals';
import { refetch, usePullToRefresh } from '@/hooks/usePullToRefresh';
import { useLanguage, type Language } from '@/i18n';
import { DAY_MS, formatClock, indiaDate, weekday } from '@/lib/time';
import { YOUR_STOP_ID } from '@/stores/mapSelection';
import { typeFor } from '@/theme/hindi';
import { colors, radii, space, type } from '@/theme/tokens';

import { allowExactAlarms, allowNotifications, askToNotify, useAlertAccess } from '../access';
import { AlertRow } from '../components/AlertRow';
import { NextAlertCard } from '../components/NextAlertCard';
import { Notice } from '../components/Notice';
import { SetAlertSheet } from '../components/SetAlertSheet';
import { useAlerts, type UpcomingAlert, type UpcomingTrip } from '../hooks/useAlerts';
import { REPEATING_KEY } from '../hooks/useRepeatingAlerts';
import { daysText } from '../repeating';
import { removeTripAlert } from '../tripAlerts';

const HEADER_TOP = 14;
const FAB_HEIGHT = 56;
const FAB_BOTTOM = 20;

type Day = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export function AlertsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const language = useLanguage();
  const headingText = useHeadingText();
  const sheet = useRef<BottomSheetHandle>(null);
  const { now, routes, next, otherTrips, repeating, setEnabled, tellsIfLate, live, candidate } =
    useAlerts(useIsFocused());
  /** Stays the same while the sheet is open, also once its alert has been set. */
  const [chosen, setChosen] = useState<Arrival>();
  const [noBus, setNoBus] = useState(false);
  const hideNoBus = useCallback(() => setNoBus(false), []);

  const pull = usePullToRefresh(() => refetch(['liveBuses'], REPEATING_KEY, ['scheduledArrivals']));
  const title = t('tabs.alerts');
  const picked = live.find(({ key }) => key === chosen?.key) ?? chosen ?? candidate;

  const openSheet = () => {
    if (!candidate) return setNoBus(true);
    setChosen(candidate);
    sheet.current?.open();
  };

  const beforeText = (minutes: number, stopId: string) =>
    t('alerts.before', { n: minutes, stop: stopName(routes, stopId, language) });

  const dayText = (time: number) => {
    if (indiaDate(time) === indiaDate(now)) return t('alerts.today');
    if (indiaDate(time) === indiaDate(now + DAY_MS)) return t('alerts.tomorrow');
    return t(`weekday.${weekday(time) as Day}.name`);
  };

  const cardFor = (upcoming: UpcomingAlert) => {
    const { buzzAt, alert } = upcoming;
    const time = { day: dayText(buzzAt), clock: formatClock(buzzAt) };
    const before = { n: alert.minutesBefore, stop: stopName(routes, alert.stopId, language) };
    if (upcoming.kind === 'repeating') {
      return { ...time, detail: t('alerts.named', { ...before, name: upcoming.alert.label }) };
    }
    const { tripId, stopId } = upcoming.alert;
    const { heading } = upcoming;
    return {
      ...time,
      detail:
        heading.kind === 'through'
          ? t('alerts.named', { ...before, name: headingText(heading) })
          : t(`alerts.bus.${heading.kind}`, { ...before, town: heading.town[language] }),
      onPress: () => router.push({ pathname: '/bus/[tripId]', params: { tripId, stop: stopId } }),
    };
  };

  const renderTrip = ({ alert, heading, busAt }: UpcomingTrip) => (
    <AlertRow
      key={alert.id}
      clock={formatClock(busAt)}
      days={dayText(busAt)}
      title={headingText(heading)}
      detail={beforeText(alert.minutesBefore, alert.stopId)}
      enabled
      onChange={() => removeTripAlert(alert)}
    />
  );

  const renderRepeating = (alert: RepeatingAlert) => (
    <AlertRow
      // The list reuses rows: a switch must not slide over from another alert.
      key={alert.id}
      clock={alert.time}
      days={daysText(alert.daysOfWeek, (day) => t(`weekday.${day as Day}.short`))}
      title={alert.label}
      detail={beforeText(alert.minutesBefore, alert.stopId)}
      enabled={alert.enabled}
      onChange={(enabled) => {
        setEnabled(alert.id, enabled);
        if (enabled) askToNotify();
      }}
    />
  );

  return (
    <View style={styles.screen}>
      <FlashList
        data={repeating}
        keyExtractor={({ id }) => id}
        renderItem={({ item }) => renderRepeating(item)}
        extraData={[language, routes]}
        ItemSeparatorComponent={Gap}
        ListHeaderComponent={
          <>
            <Text accessibilityRole="header" style={[typeFor(type.headline, title), styles.title]}>
              {title}
            </Text>
            {next ? <NextAlertCard {...cardFor(next)} /> : <NoAlerts />}
            {next ? <AccessNotice /> : null}
            {otherTrips.length > 0 ? (
              <>
                <Heading text={t('alerts.alsoSet')} />
                <View style={styles.trips}>{otherTrips.map(renderTrip)}</View>
              </>
            ) : null}
            {repeating.length > 0 ? <Heading text={t('alerts.repeating')} /> : null}
          </>
        }
        ListFooterComponent={
          tellsIfLate ? (
            <View style={styles.notice}>
              <Notice textKey="alerts.delay" />
            </View>
          ) : null
        }
        contentContainerStyle={[styles.list, { paddingTop: insets.top + HEADER_TOP }]}
        refreshControl={refreshControl({ ...pull, offset: insets.top })}
      />
      <PopIn style={styles.fab}>
        <Button
          label={t('alerts.new')}
          variant="dark"
          shape="pill"
          iconLeft="plus"
          compactLabel
          onPress={openSheet}
          style={styles.new}
        />
      </PopIn>
      {picked ? (
        <SetAlertSheet
          ref={sheet}
          tripId={picked.key}
          routeId={picked.route.id}
          stopId={YOUR_STOP_ID}
          stopName={stopName(routes, YOUR_STOP_ID, language)}
          busTitle={headingText(picked.heading)}
          time={picked.time}
        />
      ) : null}
      <Toast
        visible={noBus}
        onHide={hideNoBus}
        icon="bus"
        title={t('alerts.noBus')}
        message={t('alerts.noBusDetail')}
      />
    </View>
  );
}

const Gap = () => <View style={styles.gap} />;

function Heading({ text }: { text: string }) {
  return (
    <Text accessibilityRole="header" style={[typeFor(type.overline, text), styles.heading]}>
      {text.toUpperCase()}
    </Text>
  );
}

/** Only when the phone would keep an alert from the rider. */
function AccessNotice() {
  const { notifications, exact } = useAlertAccess();
  if (notifications !== false && exact !== false) return null;
  return (
    <View style={styles.notice}>
      {notifications === false ? (
        <Notice textKey="notify.offNotice" onPress={allowNotifications} />
      ) : (
        <Notice textKey="notify.exactNotice" onPress={allowExactAlarms} />
      )}
    </View>
  );
}

function NoAlerts() {
  const { t } = useTranslation();
  const title = t('alerts.none');
  const detail = t('alerts.noneDetail');
  return (
    <View style={styles.none}>
      <Text style={[typeFor(type.item, title), styles.ink]}>{title}</Text>
      <Text style={[typeFor(type.notice, detail), styles.muted]}>{detail}</Text>
    </View>
  );
}

function stopName(routes: Route[], stopId: string, language: Language) {
  const stop = routes.flatMap(({ stops }) => stops).find(({ id }) => id === stopId);
  return (language === 'hi' ? stop?.nameHi : stop?.nameEn) ?? '';
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  ink: { color: colors.ink },
  muted: { color: colors.muted },
  title: { marginBottom: 28, color: colors.ink },
  heading: { marginTop: 18, marginBottom: 15, color: colors.muted },
  trips: { gap: 14 },
  gap: { height: 14 },
  notice: { marginTop: 14 },
  // The last card can be scrolled clear of the button.
  list: { paddingHorizontal: space[4], paddingBottom: FAB_HEIGHT + FAB_BOTTOM + space[4] },
  fab: { position: 'absolute', right: space[4], bottom: FAB_BOTTOM },
  new: { paddingHorizontal: 19 },
  none: {
    gap: space[1],
    padding: space[5],
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.hero,
    backgroundColor: colors.surface,
  },
});
