import { FlashList } from '@shopify/flash-list';
import { useIsFocused, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FadeRise } from '@/components/motion';
import { Button, Icon, IconButton, SegmentedControl } from '@/components/ui';
import { showOnMap } from '@/stores/mapSelection';
import { typeFor } from '@/theme/hindi';
import { colors, radii, space, type } from '@/theme/tokens';

import { RouteCard } from '../components/RouteCard';
import { useRouteSummaries } from '../hooks/useRouteSummaries';
import { useSavedRoutes } from '../hooks/useSavedRoutes';

type List = 'live' | 'saved';

export function RoutesScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const [list, setList] = useState<List>('live');
  const { summaries, now, failed, retry } = useRouteSummaries(focused);
  const { saved, toggle } = useSavedRoutes();

  const savedRoutes = summaries.filter(({ route }) => saved.includes(route.id));
  const shown = list === 'saved' ? savedRoutes : summaries;
  const title = t('tabs.routes');
  const failedText = t('routes.failed');

  return (
    <View style={[styles.screen, { paddingTop: insets.top + space[2] - 1 }]}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={[typeFor(type.headline, title), styles.ink]}>
          {title}
        </Text>
        <IconButton
          icon="search"
          variant="outlined"
          size={46}
          accessibilityLabel={t('search.label')}
          onPress={() => router.push('/search')}
        />
      </View>
      <View style={styles.control}>
        <SegmentedControl
          options={[
            { key: 'live', label: t('routes.live') },
            {
              key: 'saved',
              label:
                savedRoutes.length > 0
                  ? t('routes.savedCount', { n: savedRoutes.length })
                  : t('routes.saved'),
            },
          ]}
          value={list}
          onChange={setList}
        />
      </View>
      {failed ? (
        <View style={styles.failed}>
          <Text style={[typeFor(type.message, failedText), styles.soft]}>{failedText}</Text>
          <Button label={t('bus.retry')} size={54} onPress={retry} />
        </View>
      ) : (
        <FlashList
          // Each list starts at its own top.
          key={list}
          data={shown}
          extraData={[now, saved]}
          keyExtractor={({ route }) => route.id}
          renderItem={({ item }) => (
            <RouteCard
              // The list reuses cards: a star must not go on popping on another route.
              key={item.route.id}
              summary={item}
              now={now}
              saved={saved.includes(item.route.id)}
              onToggleSaved={() => toggle(item.route.id)}
              onPress={() => {
                showOnMap({ routeId: item.route.id });
                router.navigate('/home');
              }}
            />
          )}
          ItemSeparatorComponent={Gap}
          ListEmptyComponent={list === 'saved' && summaries.length > 0 ? NothingSaved : null}
          contentContainerStyle={styles.list}
        />
      )}
    </View>
  );
}

const Gap = () => <View style={styles.gap} />;

function NothingSaved() {
  const { t } = useTranslation();
  const title = t('routes.nothingSaved');
  const detail = t('routes.nothingSavedDetail');
  return (
    <FadeRise style={styles.empty}>
      <View style={styles.emptyIcon}>
        <Icon name="star" size={32} color={colors.pine} />
      </View>
      <Text style={[typeFor(type.section, title), styles.ink, styles.centred]}>{title}</Text>
      <Text style={[typeFor(type.message, detail), styles.soft, styles.centred]}>{detail}</Text>
    </FadeRise>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  ink: { color: colors.ink },
  soft: { color: colors.soft },
  centred: { textAlign: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space[4],
  },
  control: { paddingTop: 19, paddingBottom: 12, paddingHorizontal: space[4] },
  list: { paddingHorizontal: space[4], paddingBottom: space[4] },
  gap: { height: 12 },
  failed: { gap: space[4], paddingTop: space[3], paddingHorizontal: space[4] },
  empty: { alignItems: 'center', gap: space[2], paddingTop: 72, paddingHorizontal: space[6] },
  emptyIcon: {
    width: 72,
    height: 72,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space[2],
    borderRadius: radii.pill,
    backgroundColor: colors.mint,
  },
});
