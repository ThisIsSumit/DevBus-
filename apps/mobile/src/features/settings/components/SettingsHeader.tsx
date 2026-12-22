import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { typeFor } from '@/theme/hindi';
import { colors, type } from '@/theme/tokens';

/** Back and title, as on the conductor screen. */
export function SettingsHeader({ title }: { title: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/impact'));

  return (
    <View style={[styles.header, { marginTop: insets.top }]}>
      <IconButton icon="back" accessibilityLabel={t('bus.back')} onPress={back} />
      <Text accessibilityRole="header" style={[typeFor(type.cardTitle, title), styles.title]}>
        {title}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingTop: 8,
    paddingHorizontal: 10,
  },
  title: { flex: 1, marginTop: 1.4, color: colors.ink },
});
