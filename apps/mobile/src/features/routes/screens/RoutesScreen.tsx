import { FlashList } from '@shopify/flash-list';
import { useIsFocused, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton, SegmentedControl } from '@/components/ui';
import { refreshControl } from '@/components/ui/refreshControl';
import { StateMessage } from '@/components/ui/StateMessage';
import { Text } from '@/components/ui/Text';
import { refetch, usePullToRefresh } from '@/hooks/usePullToRefresh';
import { showOnMap } from '@/stores/mapSelection';
import { typeFor } from '@/theme/hindi';
import { colors, space, type } from '@/theme/tokens';

import { RouteBones } from '../components/RouteBones';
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
  const { summaries, now, failed, loading, retry } = useRouteSummaries(focused);
  const { saved, toggle } = useSavedRoutes();

  const savedRoutes = summaries.filter(({ route }) => saved.includes(route.id));
  const shown = list === 'saved' ? savedRoutes : summaries;
  const title = t('tabs.routes');
  const pull = usePullToRefresh(() => refetch(['routes'], ['liveBuses'], ['scheduledArrivals']));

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
        <StateMessage
          icon="route"
          tone="problem"
          title={t('routes.failedTitle')}
          detail={t('state.checkConnection')}
          action={{ label: t('bus.retry'), onPress: retry }}
          style={styles.state}
        />
      ) : loading ? (
        <RouteBones />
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
          ListEmptyComponent={
            list === 'saved' && summaries.length > 0 ? (
              <StateMessage
                icon="star"
                title={t('routes.nothingSaved')}
                detail={t('routes.nothingSavedDetail')}
                action={{ label: t('routes.showAll'), onPress: () => setList('live') }}
                style={styles.state}
              />
            ) : null
          }
          refreshControl={refreshControl(pull)}
          contentContainerStyle={styles.list}
        />
      )}
    </View>
  );
}

const Gap = () => <View style={styles.gap} />;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  ink: { color: colors.ink },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space[4],
  },
  control: { paddingTop: 19, paddingBottom: 12, paddingHorizontal: space[4] },
  list: { paddingHorizontal: space[4], paddingBottom: space[4] },
  gap: { height: 12 },
  state: { paddingTop: 72 },
});
