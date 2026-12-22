import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ListRow } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { useLanguage } from '@/i18n';
import { consentHistory } from '@/lib/consent';
import { typeFor } from '@/theme/hindi';
import { colors, space, type } from '@/theme/tokens';

import { SectionHeading } from '../components/SectionHeading';
import { SettingsHeader } from '../components/SettingsHeader';
import { formatDay } from '../formatDay';

const PROMISES = [
  ['consent.duringTrip', 'consent.duringTripDetail', 'clock'],
  ['consent.neverYou', 'consent.neverYouDetail', 'eyeOff'],
  ['consent.deleted', 'consent.deletedDetail', 'trash'],
] as const;

export function ConsentHistoryScreen() {
  const { t } = useTranslation();
  const language = useLanguage();
  const insets = useSafeAreaInsets();
  // A few entries at most, one each time the promises change: no list to recycle.
  const history = [...consentHistory()].reverse();
  const none = t('settings.noConsent');
  const phoneOnly = t('settings.phoneOnly');

  return (
    <View style={styles.screen}>
      <SettingsHeader title={t('settings.consent')} />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space[6] }]}
      >
        <View style={styles.group}>
          {history.length > 0 ? (
            history.map(({ version, at }) => (
              <ListRow
                key={at}
                variant="card"
                icon="shield"
                title={t('settings.agreed', { version })}
                subtitle={formatDay(Date.parse(at), language)}
              />
            ))
          ) : (
            <Text style={[typeFor(type.message, none), styles.soft]}>{none}</Text>
          )}
          <Text style={[typeFor(type.meta, phoneOnly), styles.muted]}>{phoneOnly}</Text>
        </View>

        <SectionHeading text={t('settings.promises')} />
        <View style={styles.group}>
          {PROMISES.map(([title, detail, icon]) => (
            <ListRow key={title} variant="card" icon={icon} title={t(title)} subtitle={t(detail)} />
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  content: { paddingTop: 8, paddingHorizontal: space[4] },
  group: { gap: 10 },
  soft: { color: colors.soft },
  muted: { color: colors.muted },
});
