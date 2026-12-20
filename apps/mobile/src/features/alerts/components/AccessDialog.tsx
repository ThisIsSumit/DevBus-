import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { Button, Dialog } from '@/components/ui';
import { space } from '@/theme/tokens';

import { allowExactAlarms, closeExplanation, useAlertAccess } from '../access';

/** Android has no question of its own for exact alarms, only a settings screen. This comes before it. */
export function AccessDialog() {
  const { t } = useTranslation();
  const visible = useAlertAccess(({ explaining }) => explaining);
  return (
    <Dialog
      visible={visible}
      onClose={closeExplanation}
      title={t('notify.exactTitle')}
      message={t('notify.exactDetail')}
      actions={
        <>
          <Button
            label={t('notify.notNow')}
            variant="secondary"
            size={54}
            compactLabel
            onPress={closeExplanation}
            style={styles.action}
          />
          <Button
            label={t('notify.openSettings')}
            size={54}
            compactLabel
            onPress={allowExactAlarms}
            style={styles.action}
          />
        </>
      }
    />
  );
}

const styles = StyleSheet.create({
  // Little padding, so both labels fit on one line on a small phone.
  action: { flex: 1, paddingHorizontal: space[2] },
});
