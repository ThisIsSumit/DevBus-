import type { LiveBus, Stop } from '@devbus/shared';
import BottomSheet, { useBottomSheetScrollableCreator } from '@gorhom/bottom-sheet';
import { FlashList } from '@shopify/flash-list';
import { useMemo, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';

import { Text } from '@/components/ui/Text';
import type { Arrival } from '@/features/tracking/arrivals';
import { useLanguage } from '@/i18n';
import { typeFor } from '@/theme/hindi';
import { springs } from '@/theme/motion';
import { colors, radii, space, type } from '@/theme/tokens';

import { ArrivalRow } from './ArrivalRow';

type ArrivalListProps = {
  stop: Stop;
  arrivals: Arrival[];
  now: number;
  onPressBus: (bus: LiveBus) => void;
  onPressScheduled: (arrival: Arrival) => void;
};

type NextBusesSheetProps = ArrivalListProps & {
  ref: Ref<BottomSheet>;
  /** Heights of the two snap points. */
  peek: number;
  expanded: number;
  /** Kept at the distance from the top of the screen to the sheet. */
  position: SharedValue<number>;
};

export function NextBusesSheet({ ref, peek, expanded, position, ...list }: NextBusesSheetProps) {
  const snapPoints = useMemo(() => [peek, expanded], [peek, expanded]);

  return (
    <BottomSheet
      ref={ref}
      snapPoints={snapPoints}
      enableDynamicSizing={false}
      animationConfigs={springs.sheet}
      animatedPosition={position}
      backgroundStyle={styles.background}
      handleStyle={styles.handleArea}
      handleIndicatorStyle={styles.handle}
    >
      <ArrivalList {...list} />
    </BottomSheet>
  );
}

function ArrivalList({ stop, arrivals, now, onPressBus, onPressScheduled }: ArrivalListProps) {
  const { t } = useTranslation();
  const renderScroll = useBottomSheetScrollableCreator();
  return (
    <FlashList
      data={arrivals}
      // Tells the list to redraw its rows as the minutes count down.
      extraData={now}
      keyExtractor={(arrival) => arrival.key}
      getItemType={(arrival) => (arrival.bus ? 'live' : 'scheduled')}
      renderItem={({ item }) => (
        <ArrivalRow
          arrival={item}
          now={now}
          onPressBus={onPressBus}
          onPressScheduled={onPressScheduled}
        />
      )}
      renderScrollComponent={renderScroll}
      ListHeaderComponent={<Heading stop={stop} count={arrivals.length} />}
      ListEmptyComponent={
        <Text style={[typeFor(type.message, t('home.none')), styles.empty]}>{t('home.none')}</Text>
      }
      ItemSeparatorComponent={Gap}
      contentContainerStyle={styles.list}
    />
  );
}

const Gap = () => <View style={styles.gap} />;

/** The stop in the app's language, and under it in the other one. */
function Heading({ stop, count }: { stop: Stop; count: number }) {
  const { t } = useTranslation();
  const hindi = useLanguage() === 'hi';
  const title = t('home.next', { stop: hindi ? stop.nameHi : stop.nameEn });
  const buses = count === 1 ? t('home.oneBus') : t('home.buses', { n: count });

  return (
    <View style={styles.heading}>
      <Text accessibilityRole="header" style={[typeFor(type.section, title), styles.title]}>
        {title}
      </Text>
      <View style={styles.second}>
        <Text
          accessibilityLanguage={hindi ? 'en' : 'hi'}
          style={[hindi ? type.subtitle : type.hindi, styles.other]}
        >
          {hindi ? stop.nameEn : stop.nameHi}
        </Text>
        {count > 0 ? <Text style={[typeFor(type.count, buses), styles.count]}>{buses}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  background: {
    // The design draws only the top edge; the sides sit just outside the screen.
    marginHorizontal: -1,
    borderWidth: 1,
    borderColor: colors.line,
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    backgroundColor: colors.paper,
  },
  handleArea: { paddingTop: 11, paddingBottom: 12 },
  handle: { width: 40, height: 5, borderRadius: radii.pill, backgroundColor: colors.control },
  list: { paddingHorizontal: space[4], paddingBottom: space[4] },
  heading: { paddingHorizontal: space[1], paddingBottom: 10 },
  title: { color: colors.ink },
  second: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: -1,
  },
  other: { color: colors.muted },
  count: { color: colors.pine },
  gap: { height: 6 },
  empty: { color: colors.muted, paddingHorizontal: space[1] },
});
