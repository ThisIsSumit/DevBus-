import type { Badge } from '@devbus/shared';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { Icon, type IconName } from '@/components/ui';
import { typeFor } from '@/theme/hindi';
import { colors, space, type } from '@/theme/tokens';

const BADGES: { badge: Badge; icon: IconName; color: string; background: string }[] = [
  { badge: 'first_ride', icon: 'bus', color: colors.pine, background: colors.mint },
  { badge: 'monsoon_rider', icon: 'cloudRain', color: colors.sky, background: colors.skyTint },
  { badge: 'hill_climber', icon: 'mountain', color: colors.liveText, background: colors.sand },
  { badge: 'fifty_trips', icon: 'route', color: colors.pine, background: colors.mint },
];

export function BadgeGrid({ earned }: { earned: Badge[] }) {
  const { t } = useTranslation();
  return (
    <View style={styles.grid}>
      {BADGES.map(({ badge, icon, color, background }) => {
        const name = t(`impact.badge.${badge}`);
        const locked = !earned.includes(badge);
        return (
          <View
            key={badge}
            accessible
            accessibilityLabel={`${name}: ${t(locked ? 'impact.locked' : 'impact.earned')}`}
            style={styles.badge}
          >
            <View style={[styles.tile, locked ? styles.locked : { backgroundColor: background }]}>
              <Icon
                name={locked ? 'lock' : icon}
                size={locked ? 24 : 28}
                color={locked ? colors.locked : color}
              />
            </View>
            <Text style={[typeFor(type.tabActive, name), locked ? styles.mutedName : styles.name]}>
              {name}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', gap: space[2] },
  badge: { flex: 1, alignItems: 'center', gap: 6 },
  tile: {
    width: 60,
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
  },
  locked: { borderWidth: 2, borderStyle: 'dashed', borderColor: colors.control },
  name: { color: colors.ink, textAlign: 'center' },
  mutedName: { color: colors.muted, textAlign: 'center' },
});
