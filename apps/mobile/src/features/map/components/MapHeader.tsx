import type { Route } from '@devbus/shared';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import { AnimatedPressable, usePressScale } from '@/components/motion';
import { FilterChip, Icon } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { useLanguage } from '@/i18n';
import { typeFor } from '@/theme/hindi';
import { colors, minTouchTarget, radii, space, type } from '@/theme/tokens';

/** The chips are 36 pt tall; the row around them is 44, so their touch area is not cut off. */
const CHIP_OVERFLOW = (minTouchTarget - 36) / 2;

type MapHeaderProps = {
  top: number;
  initials: string;
  routes: Route[];
  /** A route's id. Undefined while another stop is shown: then no chip fits. */
  selected: string | 'near' | undefined;
  onSelect: (route: Route | undefined) => void;
  onSearch: () => void;
  onProfile: () => void;
};

export function MapHeader({
  top,
  initials,
  routes,
  selected,
  onSelect,
  onSearch,
  onProfile,
}: MapHeaderProps) {
  const { t } = useTranslation();
  const language = useLanguage();
  const search = usePressScale();
  const profile = usePressScale();
  const placeholder = t('home.search');

  return (
    <View style={[styles.header, { top }]}>
      <View style={styles.row}>
        <AnimatedPressable
          accessibilityRole="button"
          onPress={onSearch}
          {...search.handlers}
          style={[styles.search, search.style]}
        >
          <Icon name="search" color={colors.pine} size={22} />
          <Text numberOfLines={1} style={[typeFor(type.input, placeholder), styles.placeholder]}>
            {placeholder}
          </Text>
        </AnimatedPressable>
        <AnimatedPressable
          accessibilityRole="button"
          accessibilityLabel={t('home.profile')}
          onPress={onProfile}
          {...profile.handlers}
          style={[styles.avatar, profile.style]}
        >
          <Text style={styles.initials}>{initials}</Text>
        </AnimatedPressable>
      </View>
      <ScrollView
        horizontal
        accessibilityRole="radiogroup"
        showsHorizontalScrollIndicator={false}
        style={styles.chips}
        contentContainerStyle={styles.chipsContent}
      >
        <FilterChip
          label={t('home.nearYou')}
          selected={selected === 'near'}
          onPress={() => onSelect(undefined)}
        />
        {routes.map((route) => (
          <FilterChip
            key={route.id}
            label={route.end[language]}
            selected={route.id === selected}
            onPress={() => onSelect(route)}
          />
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    position: 'absolute',
    left: 0,
    right: 0,
    paddingHorizontal: space[4],
    pointerEvents: 'box-none',
  },
  row: { flexDirection: 'row', gap: 10, pointerEvents: 'box-none' },
  search: {
    flex: 1,
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 15,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
  },
  placeholder: { flex: 1, marginTop: 1, color: colors.muted },
  avatar: {
    width: 52,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.pill,
    backgroundColor: colors.pine,
  },
  initials: { ...type.item, color: colors.surface },
  chips: { flexGrow: 0, marginTop: 10 - CHIP_OVERFLOW },
  chipsContent: { gap: space[2], paddingVertical: CHIP_OVERFLOW },
});
