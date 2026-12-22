import { FlashList } from '@shopify/flash-list';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { colors, minTouchTarget, space, type } from '@/theme/tokens';

import { SettingsHeader } from '../components/SettingsHeader';
import licences from '../licences.json';

type Licence = (typeof licences)[number];

/** Made by `pnpm licences` from the packages the app ships with. */
export function LicencesScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.screen}>
      <SettingsHeader title={t('settings.licences')} />
      <FlashList
        data={licences}
        keyExtractor={({ name, version }) => `${name}@${version}`}
        renderItem={({ item }) => <LicenceRow licence={item} hint={t('settings.licenceOpen')} />}
        contentContainerStyle={{ ...styles.list, paddingBottom: insets.bottom + space[6] }}
      />
    </View>
  );
}

function LicenceRow({ licence, hint }: { licence: Licence; hint: string }) {
  const { name, version, license } = licence;
  const author = 'author' in licence ? licence.author : undefined;
  const homepage = 'homepage' in licence ? licence.homepage : undefined;
  const text = (
    <View style={styles.text}>
      {/* Package names are code: always in Latin type. */}
      <Text style={[type.item, styles.ink]}>
        {name} <Text style={styles.muted}>{version}</Text>
      </Text>
      <Text style={[type.meta, styles.muted]}>{author ? `${license} · ${author}` : license}</Text>
    </View>
  );
  if (!homepage) return <View style={styles.row}>{text}</View>;
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityHint={hint}
      onPress={() => void Linking.openURL(homepage).catch(() => undefined)}
      style={styles.row}
    >
      {text}
      <Icon name="chevronRight" size={18} color={colors.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  list: { paddingTop: 8, paddingHorizontal: space[4] },
  row: {
    minHeight: minTouchTarget + 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingVertical: space[2],
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  text: { flex: 1 },
  ink: { color: colors.ink },
  muted: { color: colors.muted },
});
