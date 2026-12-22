import type { Route } from '@devbus/shared';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useLanguage } from '@/i18n';
import { typeFor } from '@/theme/hindi';
import { colors, type } from '@/theme/tokens';

import { Text } from './Text';

/** "Hamirpur ↔ Una". The arrow is drawn: Manrope has none, and some phones show an emoji for it. */
export function RouteName({ route, large = false }: { route: Route; large?: boolean }) {
  const language = useLanguage();
  const start = route.start[language];
  const end = route.end[language];
  const token = large ? type.routeNameLarge : type.routeName;
  return (
    <View
      accessible
      accessibilityLabel={language === 'hi' ? route.nameHi : route.nameEn}
      style={styles.name}
    >
      <Text style={[typeFor(token, start), styles.town]}>{start}</Text>
      <Svg width={18} height={11} viewBox="0 0 18 11" fill="none" style={styles.arrow}>
        <Path
          d="M5.7.9 1.4 5.2l4.3 4.3M12.3.9l4.3 4.3-4.3 4.3M1.4 5.2h15.2"
          stroke={colors.ink}
          strokeWidth={1.9}
        />
      </Svg>
      <Text style={[typeFor(token, end), styles.town]}>{end}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  name: { flexShrink: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  town: { color: colors.ink },
  arrow: { marginHorizontal: 5 },
});
