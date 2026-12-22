import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { haptics } from '@/lib/haptics';
import { typeFor } from '@/theme/hindi';
import { colors, space, type } from '@/theme/tokens';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

const tabs = [
  { key: 'map', icon: 'map' },
  { key: 'routes', icon: 'route' },
  { key: 'alerts', icon: 'bell' },
  { key: 'me', icon: 'person' },
] as const satisfies readonly { key: string; icon: IconName }[];

export type TabKey = (typeof tabs)[number]['key'];

type TabBarProps = { active: TabKey; onSelect: (tab: TabKey) => void };

export function TabBar({ active, onSelect }: TabBarProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  return (
    <View
      accessibilityRole="tablist"
      style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 23) }]}
    >
      {tabs.map(({ key, icon }) => {
        const label = t(`tabs.${key}`);
        const selected = key === active;
        const color = selected ? colors.pine : colors.muted;
        return (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => {
              if (!selected) haptics.selection();
              onSelect(key);
            }}
            style={styles.tab}
          >
            <Icon name={icon} color={color} />
            <Text style={[typeFor(selected ? type.tabActive : type.tab, label), { color }]}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    paddingHorizontal: space[3],
    borderTopWidth: 1,
    borderTopColor: colors.line,
    backgroundColor: colors.surface,
  },
  // 12 + icon 22 + 2 + label 16 = 52 pt tall, above the 44 pt minimum.
  tab: { flex: 1, alignItems: 'center', gap: 2, paddingTop: space[3] },
});
