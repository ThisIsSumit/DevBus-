import type { LiveBus, Route } from '@devbus/shared';
import { useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Share, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { BottomSheetHandle } from '@/components/ui';
import { ReportSheet } from '@/features/report/components/ReportSheet';
import { useLanguage } from '@/i18n';
import { formatClock } from '@/lib/time';
import { YOUR_STOP_ID } from '@/stores/mapSelection';
import { colors, minTouchTarget, radii } from '@/theme/tokens';

import { takeCardOrigin } from '../cardOrigin';
import { BottomBar } from '../components/BottomBar';
import { NoTrip } from '../components/NoTrip';
import { RisingCard, type CardEnter } from '../components/RisingCard';
import { TripBones } from '../components/TripBones';
import { TripDetails } from '../components/TripDetails';
import { TripHeader, UpdatedChip } from '../components/TripHeader';
import { TripMap } from '../components/TripMap';
import { useTrip } from '../hooks/useTrip';
import { useTripView } from '../hooks/useTripView';
import { destinationOf, stopsOnTrip } from '../trip';

const HEADER_TOP = 12;
/** The part of the map above the card. */
const STRIP = 214;

export function LiveBusScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { tripId, stop = YOUR_STOP_ID } = useLocalSearchParams<{
    tripId: string;
    /** Where the rider waits. Without it, their usual stop. */
    stop?: string;
  }>();
  const trip = useTrip(tripId, useIsFocused());
  // Taken once, as the screen opens: from the row that was tapped, if there was one.
  const [origin] = useState(takeCardOrigin);
  // The card enters once, as the screen first shows it. When the bus is found, its details take
  // the place of the skeleton without entering again.
  const [first] = useState(trip.state);

  const frame = {
    cardTop: insets.top + STRIP,
    enter: trip.state === first ? (origin ?? 'below') : ('none' as CardEnter),
    headerTop: insets.top + HEADER_TOP,
    onBack: () => (router.canGoBack() ? router.back() : router.replace('/home')),
  };

  if (trip.state === 'live') {
    return <LiveTrip bus={trip.bus} route={trip.route} yourStopId={stop} {...frame} />;
  }

  return (
    <View style={styles.screen}>
      <TripHeader top={frame.headerTop} onBack={frame.onBack} />
      {trip.state === 'loading' ? (
        <RisingCard top={frame.cardTop} enter={frame.enter}>
          <TripBones />
        </RisingCard>
      ) : (
        <RisingCard top={frame.cardTop} enter={frame.enter}>
          <NoTrip
            reason={trip.state}
            onPress={trip.state === 'failed' ? trip.retry : () => router.dismissTo('/home')}
          />
        </RisingCard>
      )}
    </View>
  );
}

type LiveTripProps = {
  bus: LiveBus;
  route: Route;
  yourStopId: string;
  cardTop: number;
  enter: CardEnter;
  headerTop: number;
  onBack: () => void;
};

function LiveTrip({ bus, route, yourStopId, cardTop, enter, headerTop, onBack }: LiveTripProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const language = useLanguage();
  const reportSheet = useRef<BottomSheetHandle>(null);
  const { tripId, updatedAt } = bus.position;
  useTripView(tripId, useIsFocused());
  const stops = stopsOnTrip(route, bus);
  const destination = destinationOf(stops, yourStopId);
  if (!destination) return null;

  const share = () => {
    const outbound = bus.direction === 'outbound';
    const { stop, time } = destination;
    const message = t('bus.shareText', {
      from: (outbound ? route.start : route.end)[language],
      to: (outbound ? route.end : route.start)[language],
      stop: language === 'hi' ? stop.nameHi : stop.nameEn,
      clock: time ? formatClock(time) : '',
    });
    // Closing the share sheet without choosing is not an error worth showing.
    Share.share({ message }).catch(() => undefined);
  };

  return (
    <View style={styles.screen}>
      <View style={[styles.map, { height: cardTop + radii.sheet }]}>
        <TripMap
          bus={bus}
          route={route}
          stops={stops}
          destination={destination}
          yourStopId={yourStopId}
          padding={{ top: headerTop + minTouchTarget, bottom: radii.sheet }}
        />
      </View>
      <TripHeader top={headerTop} onBack={onBack} onShare={share}>
        <UpdatedChip updatedAt={updatedAt} />
      </TripHeader>
      <RisingCard top={cardTop} enter={enter}>
        <View style={styles.details}>
          <TripDetails
            bus={bus}
            route={route}
            stops={stops}
            destination={destination}
            yourStopId={yourStopId}
          />
        </View>
        <BottomBar
          onRide={() =>
            router.push({ pathname: '/share/[tripId]', params: { tripId, stop: yourStopId } })
          }
          onReport={() => reportSheet.current?.open()}
        />
      </RisingCard>
      <ReportSheet
        ref={reportSheet}
        tripId={tripId}
        town={(bus.direction === 'outbound' ? route.start : route.end)[language]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, overflow: 'hidden', backgroundColor: colors.mapGround },
  map: { position: 'absolute', top: 0, left: 0, right: 0 },
  // Rounded like the card, so scrolled text does not show in its corners.
  details: {
    flex: 1,
    overflow: 'hidden',
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
  },
});
