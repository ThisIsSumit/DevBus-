import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { haptics } from '@/lib/haptics';
import { typeFor } from '@/theme/hindi';
import { durations } from '@/theme/motion';
import { colors, type } from '@/theme/tokens';

import { AuthError, authService } from '../api';
import { AuthLayout } from '../components/AuthLayout';
import { CodeBoxes } from '../components/CodeBoxes';
import { TextLink } from '../components/TextLink';
import { errorProblem, type ErrorProblem } from '../errorMessage';
import { useFinishAuth } from '../hooks/useFinishAuth';
import { useMounted } from '../hooks/useMounted';
import { useResendTimer } from '../hooks/useResendTimer';
import { CODE_LENGTH } from '../otpCode';

/** How long a wrong code stays visible before the boxes empty: the shake, then a moment. */
const CLEAR_AFTER = durations.shake * 7 + 250;

/** Kept as a key, so it changes language with the rest of the screen. */
type Problem = ErrorProblem | 'shortCode';

export function OtpScreen({ phone }: { phone: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const finish = useFinishAuth();
  const mounted = useMounted();
  const { secondsLeft, restart } = useResendTimer();
  const [code, setCode] = useState('');
  const [problem, setProblem] = useState<Problem | null>(null);
  const [rejected, setRejected] = useState(false);
  const [shakes, setShakes] = useState(0);
  const [verifying, setVerifying] = useState(false);
  /** Blocks a second request before the state above has updated. */
  const busy = useRef(false);

  const verify = async (value: string) => {
    if (busy.current) return;
    if (value.length < CODE_LENGTH) {
      setProblem('shortCode');
      return;
    }
    busy.current = true;
    setVerifying(true);
    try {
      await authService.verifyCode(phone, value);
      if (mounted.current) finish(true);
    } catch (error) {
      if (!mounted.current) return;
      setProblem(errorProblem(error));
      if (error instanceof AuthError && error.reason === 'wrongCode') {
        setRejected(true);
        setShakes((count) => count + 1);
        haptics.error();
        await new Promise((resolve) => setTimeout(resolve, CLEAR_AFTER));
        setCode('');
        setRejected(false);
      }
    } finally {
      busy.current = false;
      setVerifying(false);
    }
  };

  const change = (next: string) => {
    if (busy.current) return;
    setCode(next);
    setProblem(null);
    if (next.length === CODE_LENGTH && next !== code) verify(next);
  };

  const resend = async () => {
    if (busy.current) return;
    restart();
    setCode('');
    setProblem(null);
    try {
      await authService.sendCode(phone);
    } catch (error) {
      if (mounted.current) setProblem(errorProblem(error));
    }
  };

  const message =
    problem === 'shortCode'
      ? t('auth.shortCode', { n: CODE_LENGTH })
      : problem
        ? t(`auth.problem.${problem}`)
        : '';
  const sent = t('auth.sent', { number: '' });
  const changeLabel = t('auth.change');
  const noCode = t('auth.noCode');
  const resendIn = t('auth.resendIn', { time: `0:${String(secondsLeft).padStart(2, '0')}` });
  const resendLabel = t('auth.resend');

  return (
    <AuthLayout
      title={t('auth.codeTitle')}
      backTo="/login"
      footer={
        <Button
          label={verifying ? t('auth.checking') : t('auth.verify')}
          disabled={verifying}
          onPress={() => verify(code)}
        />
      }
    >
      <View style={styles.sent}>
        <Text
          accessibilityLabel={t('auth.sentLabel', { last: phone.slice(-2) })}
          style={[typeFor(type.body, sent), styles.sentText]}
        >
          <Trans
            i18nKey="auth.sent"
            values={{ number: `+91 ${phone.slice(0, 5)} •••${phone.slice(-2)}` }}
            components={{ b: <Text style={styles.number} /> }}
          />
        </Text>
        <TextLink
          label={changeLabel}
          accessibilityHint={t('auth.changeHint')}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/login'))}
          style={typeFor(type.bodyStrong, changeLabel)}
        />
      </View>

      <View style={styles.boxes}>
        <CodeBoxes
          code={code}
          onChange={change}
          onSubmit={() => verify(code)}
          invalid={rejected}
          shakes={shakes}
        />
      </View>

      {problem ? (
        <Text
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={[typeFor(type.label, message), styles.problem]}
        >
          {message}
        </Text>
      ) : null}

      <View style={styles.resend}>
        <Text style={[typeFor(type.stop, noCode), styles.resendText]}>{noCode}</Text>
        {secondsLeft > 0 ? (
          <Text style={[typeFor(type.buttonSmall, resendIn), styles.resendTime]}>{resendIn}</Text>
        ) : (
          <TextLink
            label={resendLabel}
            onPress={resend}
            style={typeFor(type.buttonSmall, resendLabel)}
          />
        )}
      </View>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  sent: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', marginTop: 10 },
  sentText: { color: colors.soft },
  /** The number is digits, so it keeps the Latin font in both languages. */
  number: { ...type.bodyStrong, color: colors.soft },
  boxes: { marginTop: 28 },
  problem: { marginTop: 12, color: colors.signalText },
  resend: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', marginTop: 16 },
  resendText: { color: colors.muted },
  resendTime: { fontVariant: ['tabular-nums'], color: colors.ink },
});
