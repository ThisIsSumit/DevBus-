import type { PlaceName } from '@devbus/shared';
import { FlashList } from '@shopify/flash-list';
import { useIsFocused, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Keyboard, StyleSheet, View, type TextInputInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FadeRise } from '@/components/motion';
import { FilterChip, IconButton, Toast } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { useDebounced } from '@/hooks/useDebounced';
import { useLanguage } from '@/i18n';
import { showOnMap } from '@/stores/mapSelection';
import { typeFor } from '@/theme/hindi';
import { durations } from '@/theme/motion';
import { colors, space, type } from '@/theme/tokens';

import { NearMeButton } from '../components/NearMeButton';
import { StopRow, TripRow } from '../components/ResultRows';
import { SearchField } from '../components/SearchField';
import { useNearMe } from '../hooks/useNearMe';
import { useRecentSearches } from '../hooks/useRecentSearches';
import { useSearchResults, type StopResult, type TripResult } from '../hooks/useSearchResults';
import { searchedTown } from '../match';

const DEBOUNCE_MS = 200;
/** Mounts a little more than a screen of rows, so they do not rise again while scrolling. */
const DRAW_DISTANCE = 1000;
/** Rows below the screen do not wait any longer than this one. */
const MAX_STAGGERED = 10;

type Item =
  | { kind: 'heading'; key: string; text: string }
  | { kind: 'stop'; key: string; result: StopResult; last: boolean }
  | { kind: 'trip'; key: string; result: TripResult; last: boolean }
  | { kind: 'recent'; key: string }
  | { kind: 'nothing'; key: string };

export function SearchScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const language = useLanguage();
  const focused = useIsFocused();
  const input = useRef<TextInputInstance>(null);
  const [text, setText] = useState('');
  const [micHint, setMicHint] = useState(false);
  const { nearMe, find, clear } = useNearMe();
  const { recent, remember } = useRecentSearches();

  const query = useDebounced(text, DEBOUNCE_MS).trim();
  const position = nearMe.status === 'found' ? nearMe.position : undefined;
  const { now, stops, trips } = useSearchResults(query, position, focused);

  const hideMicHint = useCallback(() => setMicHint(false), []);

  const changeText = (next: string) => {
    setText(next);
    clear();
  };

  const findNearMe = () => {
    Keyboard.dismiss();
    setText('');
    void find();
  };

  const openMap = (selection: Parameters<typeof showOnMap>[0]) => {
    showOnMap(selection);
    router.dismissTo('/home');
  };

  const openStop = ({ stop }: StopResult) => {
    Keyboard.dismiss();
    remember({ en: stop.nameEn, hi: stop.nameHi });
    openMap({ stopId: stop.id });
  };

  const openTrip = (trip: TripResult) => {
    Keyboard.dismiss();
    remember(searchedTown(query, trip));
    // Without a live bus, the map lists the route's next departures.
    if (trip.bus) router.push(`/bus/${trip.bus.position.tripId}`);
    else openMap({ routeId: trip.route.id });
  };

  const items: Item[] = [
    ...(stops.length > 0 ? [heading('stops')] : []),
    ...stops.map((result, index): Item => {
      return {
        kind: 'stop',
        key: result.stop.id,
        result,
        last: index === stops.length - 1,
      };
    }),
    ...(trips.length > 0 ? [heading('routes')] : []),
    ...trips.map((result, index): Item => {
      const key = `${result.route.id}-${result.direction}`;
      return { kind: 'trip', key, result, last: index === trips.length - 1 };
    }),
    ...(query && !position && stops.length + trips.length === 0
      ? [{ kind: 'nothing', key: 'nothing' } as const]
      : []),
    ...(recent.length > 0 ? [heading('recent'), { kind: 'recent', key: 'chips' } as const] : []),
  ];

  return (
    <View style={[styles.screen, { paddingTop: insets.top + space[3] }]}>
      <View style={styles.header}>
        <IconButton
          icon="back"
          accessibilityLabel={t('search.back')}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))}
        />
        <SearchField
          ref={input}
          value={text}
          onChange={changeText}
          onMic={() => {
            input.current?.focus();
            setMicHint(true);
          }}
        />
      </View>
      {/* Holds the toast too, which must not cover what is being said into the field. */}
      <View style={styles.results}>
        <FlashList
          data={items}
          // Tells the list to redraw its rows as the minutes count down.
          extraData={now}
          keyExtractor={(item) => item.key}
          getItemType={(item) => item.kind}
          renderItem={({ item, index }) => (
            <FadeRise key={item.key} delay={Math.min(index, MAX_STAGGERED) * durations.stagger}>
              {renderItem(item)}
            </FadeRise>
          )}
          drawDistance={DRAW_DISTANCE}
          ListHeaderComponent={<NearMeButton status={nearMe.status} onPress={findNearMe} />}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + space[6] }]}
        />
        <Toast
          visible={micHint}
          onHide={hideMicHint}
          icon="mic"
          title={t('search.micTitle')}
          message={t('search.micHint')}
        />
      </View>
    </View>
  );

  function heading(name: 'stops' | 'routes' | 'recent'): Item {
    return { kind: 'heading', key: name, text: t(`search.${name}`) };
  }

  function renderItem(item: Item) {
    switch (item.kind) {
      case 'heading':
        return (
          <Text
            accessibilityRole="header"
            style={[typeFor(type.overline, item.text), styles.heading]}
          >
            {item.text.toUpperCase()}
          </Text>
        );
      case 'stop':
        return (
          <View style={!item.last && styles.between}>
            <StopRow result={item.result} onPress={() => openStop(item.result)} />
          </View>
        );
      case 'trip':
        return (
          <View style={!item.last && styles.between}>
            <TripRow result={item.result} now={now} onPress={() => openTrip(item.result)} />
          </View>
        );
      case 'recent':
        return (
          <View style={styles.chips}>
            {recent.map((place: PlaceName) => (
              <FilterChip
                key={place.en}
                label={place[language]}
                size="md"
                onPress={() => changeText(place[language])}
              />
            ))}
          </View>
        );
      case 'nothing': {
        const message = t('search.noResults', { text: query });
        return (
          <Text
            accessibilityLiveRegion="polite"
            style={[typeFor(type.message, message), styles.nothing]}
          >
            {message}
          </Text>
        );
      }
    }
  }
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    paddingLeft: space[2],
    paddingRight: space[4],
  },
  results: { flex: 1 },
  list: { paddingTop: 12.5, paddingHorizontal: space[5] },
  heading: { paddingTop: 20.5, paddingBottom: 6, color: colors.muted },
  between: { paddingBottom: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2], paddingTop: space[1] },
  nothing: { paddingTop: space[3], color: colors.soft },
});
