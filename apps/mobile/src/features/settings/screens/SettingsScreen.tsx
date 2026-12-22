import Constants from 'expo-constants';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, AppState, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Dialog, Icon, LanguageToggle, ListRow, Switch } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import {
  allowExactAlarms,
  allowNotifications,
  refreshAccess,
  useAlertAccess,
} from '@/features/alerts/access';
import { refreshGps } from '@/features/sharing/sharing';
import { haptics } from '@/lib/haptics';
import { getSession } from '@/lib/session';
import { typeFor } from '@/theme/hindi';
import { colors, space, type } from '@/theme/tokens';

import { SectionHeading } from '../components/SectionHeading';
import { SettingsHeader } from '../components/SettingsHeader';
import { setBatterySaver, useBatterySaver } from '../batterySaver';
import licences from '../licences.json';
import { deleteAccount, downloadMyData } from '../privacy';

type Status = { text: string; alert?: boolean };

export function SettingsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { notifications, exact } = useAlertAccess();
  const saver = useBatterySaver((state) => state.on);
  const [signedIn, setSignedIn] = useState(false);
  const [busy, setBusy] = useState<'download' | 'delete'>();
  const [status, setStatus] = useState<Status>();
  const [confirming, setConfirming] = useState(false);

  // The rider may have changed them in the phone's settings meanwhile.
  useFocusEffect(
    useCallback(() => {
      void refreshAccess().catch(() => undefined);
      const subscription = AppState.addEventListener('change', (state) => {
        if (state === 'active') void refreshAccess().catch(() => undefined);
      });
      return () => subscription.remove();
    }, []),
  );

  useEffect(() => {
    let live = true;
    void getSession().then((session) => live && setSignedIn(session !== undefined));
    return () => {
      live = false;
    };
  }, []);

  /** Read out at once, and shown under the privacy rows. */
  const show = (next: Status) => {
    setStatus(next);
    AccessibilityInfo.announceForAccessibility(next.text);
  };

  const changeSaver = (on: boolean) => {
    setBatterySaver(on);
    void refreshGps();
  };

  const download = async () => {
    setBusy('download');
    show({ text: t('settings.downloading') });
    try {
      const name = await downloadMyData();
      if (name) {
        haptics.success();
        show({ text: t('settings.downloaded', { name }) });
      } else setStatus(undefined);
    } catch {
      haptics.error();
      show({ text: t('settings.downloadFailed'), alert: true });
    } finally {
      setBusy(undefined);
    }
  };

  const remove = async () => {
    setBusy('delete');
    try {
      await deleteAccount();
      setConfirming(false);
      setSignedIn(false);
      haptics.success();
      show({ text: t('settings.deleted') });
    } catch {
      setConfirming(false);
      haptics.error();
      show({ text: t('settings.deleteFailed'), alert: true });
    } finally {
      setBusy(undefined);
    }
  };

  const chevron = <Icon name="chevronRight" size={20} color={colors.muted} />;
  const version = Constants.expoConfig?.version ?? '';

  return (
    <View style={styles.screen}>
      <SettingsHeader title={t('settings.title')} />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space[6] }]}
      >
        <SectionHeading text={t('settings.language')} />
        <ListRow
          variant="card"
          icon="globe"
          title={t('settings.language')}
          subtitle={t('settings.languageDetail')}
          right={<LanguageToggle />}
        />

        <SectionHeading text={t('settings.notifications')} />
        <View style={styles.group}>
          <ListRow
            variant="card"
            icon="bell"
            tone={notifications === false ? 'sand' : 'mint'}
            title={t('settings.notifications')}
            subtitle={
              notifications === undefined
                ? undefined
                : t(notifications ? 'settings.notificationsOn' : 'settings.notificationsOff')
            }
            right={
              notifications === false ? (
                <Button
                  label={t('settings.turnOn')}
                  size={44}
                  compactLabel
                  onPress={allowNotifications}
                />
              ) : undefined
            }
          />
          {Platform.OS === 'android' && notifications ? (
            <ListRow
              variant="card"
              icon="clock"
              tone={exact === false ? 'sand' : 'mint'}
              title={t('settings.exact')}
              subtitle={t(exact === false ? 'settings.exactOff' : 'settings.exactOn')}
              right={
                exact === false ? (
                  <Button
                    label={t('settings.allow')}
                    size={44}
                    variant="secondary"
                    compactLabel
                    onPress={allowExactAlarms}
                  />
                ) : undefined
              }
            />
          ) : null}
        </View>

        <SectionHeading text={t('settings.battery')} />
        <ListRow
          variant="card"
          icon="battery"
          title={t('settings.batterySaver')}
          subtitle={t('settings.batterySaverDetail')}
          right={
            <Switch
              value={saver}
              onValueChange={changeSaver}
              accessibilityLabel={t('settings.batterySaver')}
            />
          }
        />

        <SectionHeading text={t('settings.privacy')} />
        <View style={styles.group}>
          <ListRow
            variant="card"
            icon="download"
            title={t('settings.download')}
            subtitle={t(signedIn ? 'settings.downloadDetail' : 'settings.downloadGuest')}
            right={chevron}
            onPress={busy ? undefined : () => void download()}
          />
          <ListRow
            variant="card"
            icon="shield"
            title={t('settings.consent')}
            subtitle={t('settings.consentDetail')}
            right={chevron}
            onPress={() => router.push('/settings/consent')}
          />
          {signedIn ? (
            <ListRow
              variant="card"
              icon="trash"
              tone="sand"
              title={t('settings.delete')}
              subtitle={t('settings.deleteDetail')}
              right={chevron}
              onPress={() => setConfirming(true)}
            />
          ) : null}
        </View>
        {/* Android reads changes out by itself; iOS hears them from `show`. */}
        <View accessibilityLiveRegion="polite">
          {status ? (
            <Text
              style={[
                typeFor(type.meta, status.text),
                styles.status,
                status.alert ? styles.alert : undefined,
              ]}
            >
              {status.text}
            </Text>
          ) : null}
        </View>

        <SectionHeading text={t('settings.about')} />
        <View style={styles.group}>
          <ListRow
            variant="card"
            icon="info"
            title={t('settings.version', { version })}
            subtitle={t('settings.versionDetail')}
          />
          <ListRow
            variant="card"
            icon="document"
            title={t('settings.licences')}
            subtitle={t('settings.licencesDetail', { n: licences.length })}
            right={chevron}
            onPress={() => router.push('/settings/licences')}
          />
        </View>
      </ScrollView>

      <Dialog
        visible={confirming}
        onClose={() => busy !== 'delete' && setConfirming(false)}
        title={t('settings.deleteTitle')}
        message={t('settings.deleteMessage')}
        actions={
          <>
            <Button
              label={t('settings.deleteKeep')}
              variant="secondary"
              size={54}
              compactLabel
              disabled={busy === 'delete'}
              onPress={() => setConfirming(false)}
              style={styles.action}
            />
            <Button
              label={busy === 'delete' ? t('settings.deleting') : t('settings.deleteConfirm')}
              variant="dark"
              size={54}
              compactLabel
              disabled={busy === 'delete'}
              onPress={() => void remove()}
              style={styles.action}
            />
          </>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  content: { paddingHorizontal: space[4] },
  group: { gap: 10 },
  status: { marginTop: 10, color: colors.soft },
  alert: { color: colors.signalText },
  action: { flex: 1 },
});
