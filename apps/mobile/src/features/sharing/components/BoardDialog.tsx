import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { Button, Dialog } from '@/components/ui';
import { useHeadingText } from '@/features/map/hooks/useHeadingText';
import type { Arrival } from '@/features/tracking/arrivals';
import type { ShareParams } from '@/hooks/useReturnToBus';
import { formatClock } from '@/lib/time';
import { space } from '@/theme/tokens';

type BoardDialogProps = { arrival: Arrival | undefined; onClose: () => void };

/** Asked before anything is shared, so a tap by mistake never starts the GPS. */
export function BoardDialog({ arrival, onClose }: BoardDialogProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const headingText = useHeadingText();

  const board = () => {
    onClose();
    if (!arrival?.scheduledTripId) return;
    const params: ShareParams = {
      tripId: arrival.scheduledTripId,
      departure: '1',
      route: arrival.route.id,
      direction: arrival.direction,
    };
    router.push({ pathname: '/share/[tripId]', params });
  };

  return (
    <Dialog
      visible={arrival !== undefined}
      onClose={onClose}
      title={t('board.title')}
      message={
        arrival &&
        t('board.detail', { bus: headingText(arrival.heading), clock: formatClock(arrival.time) })
      }
      actions={
        <>
          <Button
            label={t('board.no')}
            variant="secondary"
            size={54}
            compactLabel
            onPress={onClose}
            style={styles.action}
          />
          <Button
            label={t('board.yes')}
            size={54}
            compactLabel
            onPress={board}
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
