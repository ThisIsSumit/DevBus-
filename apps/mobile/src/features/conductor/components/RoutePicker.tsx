import type { Route } from '@devbus/shared';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Keyboard, Pressable, StyleSheet, View } from 'react-native';

import { BottomSheet, Icon, RouteName, type BottomSheetHandle } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { useLanguage } from '@/i18n';
import { haptics } from '@/lib/haptics';
import { typeFor } from '@/theme/hindi';
import { colors, radii, space, type } from '@/theme/tokens';

type RoutePickerProps = { routes: Route[]; value: Route; onChange: (route: Route) => void };

export function RoutePicker({ routes, value, onChange }: RoutePickerProps) {
  const { t } = useTranslation();
  const language = useLanguage();
  const sheet = useRef<BottomSheetHandle>(null);
  const label = t('conductor.route');
  const nameOf = (route: Route) => (language === 'hi' ? route.nameHi : route.nameEn);

  return (
    <View>
      <Text style={[typeFor(type.label, label), styles.label]}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${nameOf(value)}`}
        onPress={() => {
          Keyboard.dismiss();
          sheet.current?.open();
        }}
        style={({ pressed }) => [styles.field, pressed && styles.pressed]}
      >
        <RouteName route={value} large />
        <Icon name="chevronDown" size={24} color={colors.ink} />
      </Pressable>

      <BottomSheet ref={sheet} title={label}>
        <View accessibilityRole="radiogroup" style={styles.options}>
          {routes.map((route) => {
            const selected = route.id === value.id;
            return (
              <Pressable
                key={route.id}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                accessibilityLabel={nameOf(route)}
                onPress={() => {
                  haptics.selection();
                  onChange(route);
                  sheet.current?.close();
                }}
                style={({ pressed }) => [
                  styles.field,
                  selected && styles.selected,
                  pressed && styles.pressed,
                ]}
              >
                <RouteName route={route} large />
                {selected ? <Icon name="check" size={24} color={colors.pine} /> : null}
              </Pressable>
            );
          })}
        </View>
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { marginBottom: 6, color: colors.muted },
  field: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
    paddingVertical: space[2],
    paddingLeft: 16,
    paddingRight: 13,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.control,
    backgroundColor: colors.surface,
  },
  pressed: { opacity: 0.7 },
  options: { gap: space[2] },
  selected: { borderColor: colors.pine, backgroundColor: colors.mint },
});
