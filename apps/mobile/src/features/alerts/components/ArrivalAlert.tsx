import { usePathname, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FadeRise, PopIn } from '@/components/motion';
import { Button, DialogCard, InfoChip, StatusPill } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { useLiveBuses } from '@/features/tracking/hooks/useLiveBuses';
import { useRoutes } from '@/features/tracking/hooks/useTransit';
import { useAnnounceEta } from '@/hooks/useAnnounceEta';
import { useNowUntil } from '@/hooks/useNowUntil';
import { useLanguage } from '@/i18n';
import { haptics } from '@/lib/haptics';
import { formatClock, minutesUntil } from '@/lib/time';
import { typeFor } from '@/theme/hindi';
import { timings } from '@/theme/motion';
import { colors, fonts, space, type } from '@/theme/tokens';

import { hideArrival, type Arrival } from '../arrival';
import { formatLeft } from '../savedAlert';
import { setTripAlert, snoozeOnServer } from '../tripAlerts';

import { ArrivalBanner, BANNER_HEIGHT } from './ArrivalBanner';
import { CountdownRing } from './CountdownRing';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const SNOOZE_MINUTES = 2;
/** The banner lands first, then the screen dims and the dialog pops in. */
const DIALOG_AT = 600;
/** Long enough to read the line after Snooze. */
const CLOSE_AFTER = 2200;

export function ArrivalAlert({ time: savedTime, demo, ...alert }: Arrival) {
  const { tripId, routeId, stopId, minutesBefore } = alert;
  const { t } = useTranslation();
  const language = useLanguage();
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();

  const { data: routes } = useRoutes();
  const route = routes?.find(({ id }) => id === routeId);
  const routeIds = useMemo(() => [routeId], [routeId]);
  const bus = useLiveBuses(routeIds, true).find(({ position }) => position.tripId === tripId);
  const eta = demo ? undefined : bus?.etas[stopId];
  const time = eta ? Date.parse(eta) : savedTime;

  const now = useNowUntil(time, reduceMotion ? MINUTE : SECOND);
  const here = now >= time;
  const minutes = minutesUntil(time, now);
  const [firstMinutes] = useState(minutes);
  useAnnounceEta(here ? t('arrival.here') : t('arrival.title', { n: minutes }));
  const [snoozedUntil, setSnoozedUntil] = useState<number>();

  useEffect(() => haptics.arrival(), []);

  useEffect(() => {
    if (!snoozedUntil) return;
    const timer = setTimeout(hideArrival, CLOSE_AFTER);
    return () => clearTimeout(timer);
  }, [snoozedUntil]);

  const snooze = () => {
    const until = Date.now() + SNOOZE_MINUTES * MINUTE;
    haptics.selection();
    const { alertId, repeating } = alert;
    // A repeating alert is the server's alone.
    if (!repeating) setTripAlert({ ...alert, serverId: alertId, snoozedUntil: until });
    else if (alertId) snoozeOnServer(alertId, tripId, SNOOZE_MINUTES);
    setSnoozedUntil(until);
  };
  const track = () => {
    hideArrival();
    if (pathname !== `/bus/${tripId}`) {
      router.push({ pathname: '/bus/[tripId]', params: { tripId, stop: stopId } });
    }
  };

  if (!route) return null;
  const stop = route.stops.find(({ id }) => id === stopId);
  const stopName = (language === 'hi' ? stop?.nameHi : stop?.nameEn) ?? '';
  // A trip that ends at your stop started at the other end of the route.
  const from = (bus?.direction === 'outbound' ? route.start : route.end)[language];
  const top = insets.top + space[3];
  const snoozed = snoozedUntil && t('arrival.snoozed', { clock: formatClock(snoozedUntil) });

  return (
    <Modal
      visible
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="none"
      onRequestClose={hideArrival}
    >
      <Scrim />
      <ScrollView
        bounces={false}
        contentContainerStyle={[
          styles.content,
          { paddingTop: top + BANNER_HEIGHT + space[3], paddingBottom: insets.bottom + space[3] },
        ]}
      >
        <View style={styles.above} />
        <PopIn delay={DIALOG_AT} style={styles.dialog}>
          <DialogCard
            media={
              <CountdownRing
                time={time}
                total={minutesBefore * MINUTE}
                text={
                  reduceMotion ? `${here ? 0 : minutes} ${t('eta.min')}` : formatLeft(time - now)
                }
                part={here ? 0 : Math.min(1, minutes / minutesBefore)}
              />
            }
            title={here ? t('arrival.here') : t('arrival.title', { n: minutes })}
            message={
              <Trans
                i18nKey="arrival.leave"
                values={{ stop: stopName, clock: formatClock(time) }}
                components={{
                  b: (
                    <Text style={typeFor({ ...type.message, fontFamily: fonts.bold }, stopName)} />
                  ),
                }}
              />
            }
            actions={
              snoozed ? (
                <FadeRise style={styles.snoozed}>
                  <Text
                    accessibilityLiveRegion="polite"
                    style={[typeFor(type.item, snoozed), styles.snoozedText]}
                  >
                    {snoozed}
                  </Text>
                </FadeRise>
              ) : (
                <>
                  {/* Not once the bus would be at the stop before the next buzz. */}
                  {time - now > SNOOZE_MINUTES * MINUTE ? (
                    <Button
                      label={t('arrival.snooze', { n: SNOOZE_MINUTES })}
                      variant="secondary"
                      size={54}
                      compactLabel
                      onPress={snooze}
                      style={styles.snooze}
                    />
                  ) : null}
                  <Button
                    label={t('arrival.track')}
                    size={54}
                    compactLabel
                    onPress={track}
                    style={styles.track}
                  />
                </>
              )
            }
          >
            <View style={styles.chips}>
              {bus ? (
                <>
                  <InfoChip
                    tone="live"
                    label={
                      bus.position.sharers === 1
                        ? t('bus.oneSharing')
                        : t('bus.sharing', { n: bus.position.sharers })
                    }
                  />
                  <StatusPill status={bus.status === 'delayed' ? 'late' : 'onTime'} size="md" />
                </>
              ) : null}
            </View>
          </DialogCard>
        </PopIn>
        <View style={styles.below} />
      </ScrollView>
      <ArrivalBanner top={top} message={t('arrival.banner', { from, n: firstMinutes })} />
    </Modal>
  );
}

function Scrim() {
  const reduceMotion = useReducedMotion();
  const opacity = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => {
    if (!reduceMotion) opacity.set(withDelay(DIALOG_AT, withTiming(1, timings.base)));
  }, [opacity, reduceMotion]);
  const animatedStyle = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  return <Animated.View style={[styles.scrim, animatedStyle]} />;
}

const styles = StyleSheet.create({
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: colors.scrimStrong },
  content: { flexGrow: 1, alignItems: 'center', paddingHorizontal: space[5] },
  // Above the middle, as in the design. On a short screen both give way.
  above: { flexGrow: 84 },
  below: { flexGrow: 228 },
  dialog: { width: '100%', maxWidth: 400 },
  chips: {
    minHeight: 29,
    marginTop: -3,
    marginBottom: 3,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: space[2],
  },
  // Little padding, so both labels fit on one line on a small phone.
  snooze: { flex: 1.1, paddingHorizontal: space[2] },
  track: { flex: 1, paddingHorizontal: space[2] },
  snoozed: { flex: 1, minHeight: 54, justifyContent: 'center' },
  snoozedText: { color: colors.pine, textAlign: 'center' },
});
