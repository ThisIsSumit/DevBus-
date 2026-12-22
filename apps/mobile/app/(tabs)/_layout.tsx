import { Tabs } from 'expo-router';
import { useReducedMotion } from 'react-native-reanimated';

import { TabBar, type TabKey } from '@/components/ui';

const routeOf = {
  map: 'home',
  routes: 'routes',
  alerts: 'alerts',
  me: 'impact',
} as const satisfies Record<TabKey, string>;

const keys = Object.keys(routeOf) as TabKey[];

export default function TabsLayout() {
  const reduceMotion = useReducedMotion();
  return (
    <Tabs
      screenOptions={{ headerShown: false, animation: reduceMotion ? 'none' : 'fade' }}
      tabBar={({ state, navigateToTab }) => {
        const current = state.routes[state.index]?.name;
        return (
          <TabBar
            active={keys.find((key) => routeOf[key] === current) ?? 'map'}
            onSelect={(key) => {
              const route = state.routes.find(({ name }) => name === routeOf[key]);
              if (route) navigateToTab(route.key);
            }}
          />
        );
      }}
    >
      {keys.map((key) => (
        <Tabs.Screen key={key} name={routeOf[key]} />
      ))}
    </Tabs>
  );
}
