import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { Button, Dialog } from '@/components/ui';
import { haptics } from '@/lib/haptics';
import { space } from '@/theme/tokens';

import { answerOnBus, useOnBusQuestion } from '../onBus';

/** "Are you on this bus?", when the server finds the phone far from the others on it. */
export function OnBusDialog() {
  const { t } = useTranslation();
  const asked = useOnBusQuestion(({ tripId }) => tripId !== undefined);

  useEffect(() => {
    if (asked) haptics.arrival();
  }, [asked]);

  const answer = (onBus: boolean) => void answerOnBus(onBus);
  return (
    <Dialog
      visible={asked}
      // Closing without an answer keeps sharing, as "yes" does, but tells the server nothing.
      onClose={() => useOnBusQuestion.setState({ tripId: undefined })}
      title={t('onBus.title')}
      message={t('onBus.detail')}
      actions={
        <>
          <Button
            label={t('onBus.no')}
            variant="secondary"
            size={54}
            compactLabel
            onPress={() => answer(false)}
            style={styles.action}
          />
          <Button
            label={t('onBus.yes')}
            size={54}
            compactLabel
            onPress={() => answer(true)}
            style={styles.action}
          />
        </>
      }
    />
  );
}

const styles = StyleSheet.create({
  // As in BoardDialog: both labels on one line on a small phone.
  action: { flex: 1, paddingHorizontal: space[2] },
});
