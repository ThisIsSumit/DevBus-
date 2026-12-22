import type { LiveBus, Route, Stop } from '@devbus/shared';
import type BottomSheet from '@gorhom/bottom-sheet';
import { useIsFocused, useRouter } from 'expo-router';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { StateMessage } from '@/components/ui/StateMessage';
import { BoardDialog } from '@/features/sharing/components/BoardDialog';
import { headingAt, type Arrival } from '@/features/tracking/arrivals';
import { minutesSilent } from '@/features/tracking/silence';
import { useLanguage, type Language } from '@/i18n';
import { mark } from '@/lib/perf';
import { profile } from '@/mocks/profile';
import { showOnMap, useMapSelection, YOUR_STOP_ID } from '@/stores/mapSelection';
import { colors } from '@/theme/tokens';

import { HomeBones } from '../components/HomeBones';
import { LiveMap, type LiveMapHandle } from '../components/LiveMap';
import { MapHeader } from '../components/MapHeader';
import { NextBusesSheet } from '../components/NextBusesSheet';
import { RecenterButton } from '../components/RecenterButton';
import { useHeadingText } from '../hooks/useHeadingText';
import { useHomeData } from '../hooks/useHomeData';

type Meter = typeof import('@/features/profiling/FpsMeter');
/** Profiling builds only: other builds leave it out. */
const FpsMeter =
  process.env.EXPO_PUBLIC_PROFILE === '1'
    ? // eslint-disable-next-line @typescript-eslint/no-require-imports
      (require('@/features/profiling/FpsMeter') as Meter).FpsMeter
    : () => null;

const HEADER_TOP = 14;
/** Puts the stop where the design has it, between the chips and the sheet. */
const MAP_TOP = 160;
/** The sheet rests at 40%, or higher to fit the design's three cards, up to half the screen. */
const PEEK = 0.4;
const THREE_CARDS = 328;
const MAX_PEEK = 0.5;
const EXPANDED = 0.85;

export function HomeScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const language = useLanguage();
  const focused = useIsFocused();
  const headingText = useHeadingText();
  const map = useRef<LiveMapHandle>(null);
  const [height, setHeight] = useState(0);
  const sheet = useRef<BottomSheet>(null);
  const [boarding, setBoarding] = useState<Arrival>();
  const selection = useMapSelection();
  const { stopId, routeId } = selection;
  const { now, loading, failed, retry, stop, yourStop, yourRoutes, arrivals, lines, buses } =
    useHomeData(stopId, routeId, focused);

  const peek = Math.max(height * PEEK, Math.min(THREE_CARDS, height * MAX_PEEK));
  // Below the screen until the sheet has been laid out.
  const sheetPosition = useSharedValue(10000);

  const openBus = (bus: LiveBus) =>
    router.push({
      pathname: '/bus/[tripId]',
      params: { tripId: bus.position.tripId, stop: stopId },
    });

  const showSelection = useEffectEvent(() => {
    const route = yourRoutes.find(({ id }) => id === routeId);
    if (route) map.current?.showRoute(route);
    else map.current?.showStop();
    sheet.current?.snapToIndex(0);
  });
  // Picked with a chip here, or in Search while this tab was underneath.
  useEffect(() => showSelection(), [selection]);

  const recenter = () => {
    if (stopId === YOUR_STOP_ID) map.current?.showStop();
    else showOnMap({});
  };

  return (
    <View
      style={styles.screen}
      onLayout={(event) => setHeight(Math.round(event.nativeEvent.layout.height))}
    >
      {stop && yourStop && height > 0 ? (
        <>
          <LiveMap
            ref={map}
            stop={stop}
            stops={[
              {
                stop: yourStop,
                label: t('home.you', { stop: shortName(yourStop, yourRoutes, language) }),
                yours: true,
              },
              ...(stop.id === yourStop.id
                ? []
                : [{ stop, label: nameIn(stop, language), yours: false }]),
            ]}
            routes={lines}
            buses={buses.map(({ bus, route }) => {
              const title = headingText(headingAt(route, bus.direction, stopId));
              const n = minutesSilent(bus.position.updatedAt, now);
              const label =
                n > 0 ? t('home.silentBus', { title, n }) : t('home.busLabel', { title });
              return { bus, route, label };
            })}
            padding={{ top: insets.top + MAP_TOP, bottom: peek }}
            onPressBus={openBus}
            onReady={() => {
              mark('mapReady');
              if (routeId) showOnMap({ stopId, routeId });
            }}
          />
          <RecenterButton
            sheetPosition={sheetPosition}
            restingPosition={height - peek}
            onPress={recenter}
          />
          <MapHeader
            top={insets.top + HEADER_TOP}
            initials={profile.initials}
            routes={yourRoutes}
            selected={routeId ?? (stopId === YOUR_STOP_ID ? 'near' : undefined)}
            onSelect={(route) => showOnMap({ routeId: route?.id })}
            onSearch={() => router.push('/search')}
            onProfile={() => router.navigate('/impact')}
          />
          <NextBusesSheet
            ref={sheet}
            stop={stop}
            arrivals={arrivals}
            now={now}
            peek={peek}
            // Measured below the status bar, as the search pill is.
            expanded={(height - insets.top) * EXPANDED}
            position={sheetPosition}
            onPressBus={openBus}
            onPressScheduled={setBoarding}
          />
          <BoardDialog arrival={boarding} onClose={() => setBoarding(undefined)} />
          <FpsMeter />
        </>
      ) : failed ? (
        <View style={[styles.failed, { paddingTop: insets.top + MAP_TOP }]}>
          <StateMessage
            icon="route"
            tone="problem"
            title={t('routes.failedTitle')}
            detail={t('state.checkConnection')}
            action={{ label: t('bus.retry'), onPress: retry }}
          />
        </View>
      ) : loading && height > 0 ? (
        <HomeBones peek={peek} />
      ) : null}
    </View>
  );
}

const nameIn = (stop: Stop, language: Language) => (language === 'hi' ? stop.nameHi : stop.nameEn);

/** "Hamirpur Bus Stand" without its town: riders know which town they are in. */
function shortName(stop: Stop, routes: Route[], language: Language) {
  const name = nameIn(stop, language);
  const town = routes
    .flatMap((route) => [route.start[language], route.end[language]])
    .find((candidate) => name.startsWith(`${candidate} `));
  return town ? name.slice(town.length + 1) : name;
}

const styles = StyleSheet.create({
  screen: { flex: 1, overflow: 'hidden', backgroundColor: colors.mapGround },
  failed: { flex: 1, backgroundColor: colors.paper },
});
