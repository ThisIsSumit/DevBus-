import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { typeFor } from '@/theme/hindi';
import { colors, space, type } from '@/theme/tokens';

import type { SharingProblem as Problem } from '../sharing';

type SharingProblemProps = {
  /** The others have a screen of their own: sign-in, and the one that explains the permission. */
  problem: Exclude<Problem, 'signedOut' | 'notAllowed'>;
  onRetry: () => void;
  onLeave: () => void;
};

/** Why this bus is not being shared, and what to do about it. */
export function SharingProblem({ problem, onRetry, onLeave }: SharingProblemProps) {
  const { t } = useTranslation();
  const title = t(`share.problem.${problem}`);
  const detail = t(`share.problem.${problem}Detail`);
  const openSettings = () => void Linking.openSettings().catch(() => undefined);
  const gone = problem === 'notRunning';
  return (
    <View style={styles.block}>
      <Text accessibilityRole="header" style={[typeFor(type.title, title), styles.title]}>
        {title}
      </Text>
      <Text style={[typeFor(type.message, detail), styles.detail]}>{detail}</Text>
      {problem === 'notPrecise' ? (
        <Button label={t('share.problem.openSettings')} onPress={openSettings} />
      ) : null}
      <Button
        label={t(gone ? 'bus.nextBuses' : 'share.problem.retry')}
        variant={problem === 'notPrecise' ? 'secondary' : 'primary'}
        onPress={gone ? onLeave : onRetry}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: space[3], paddingHorizontal: space[5] },
  title: { color: colors.ink },
  detail: { marginTop: -space[1], marginBottom: space[3], color: colors.soft },
});
