import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui';
import { haptics } from '@/lib/haptics';
import { durations } from '@/theme/motion';
import { colors, type } from '@/theme/tokens';

import { AuthError, authService } from '../api';
import { AuthLayout } from '../components/AuthLayout';
import { CodeBoxes } from '../components/CodeBoxes';
import { TextLink } from '../components/TextLink';
import { errorMessage } from '../errorMessage';
import { useFinishAuth } from '../hooks/useFinishAuth';
import { useMounted } from '../hooks/useMounted';
import { useResendTimer } from '../hooks/useResendTimer';
import { CODE_LENGTH } from '../otpCode';

/** How long a wrong code stays visible before the boxes empty: the shake, then a moment. */
const CLEAR_AFTER = durations.shake * 7 + 250;

export function OtpScreen({ phone }: { phone: string }) {
  const router = useRouter();
  const finish = useFinishAuth();
  const mounted = useMounted();
  const { secondsLeft, restart } = useResendTimer();
  const [code, setCode] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [rejected, setRejected] = useState(false);
  const [shakes, setShakes] = useState(0);
  const [verifying, setVerifying] = useState(false);
  /** Blocks a second request before the state above has updated. */
  const busy = useRef(false);

  const verify = async (value: string) => {
    if (busy.current) return;
    if (value.length < CODE_LENGTH) {
      setProblem(`Enter all ${CODE_LENGTH} digits.`);
      return;
    }
    busy.current = true;
    setVerifying(true);
    try {
      // Phase 4: keep the returned session in secure storage.
      await authService.verifyCode(phone, value);
      if (mounted.current) finish();
    } catch (error) {
      if (!mounted.current) return;
      setProblem(errorMessage(error));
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
      if (mounted.current) setProblem(errorMessage(error));
    }
  };

  return (
    <AuthLayout
      title="Enter the code"
      backTo="/login"
      footer={
        <Button
          label={verifying ? 'Checking…' : 'Verify'}
          disabled={verifying}
          onPress={() => verify(code)}
        />
      }
    >
      <View style={styles.sent}>
        <Text
          accessibilityLabel={`Sent to plus 91, number ending in ${phone.slice(-2)}`}
          style={styles.sentText}
        >
          Sent to{' '}
          <Text style={styles.number}>
            +91 {phone.slice(0, 5)} •••{phone.slice(-2)}
          </Text>
          .{' '}
        </Text>
        <TextLink
          label="Change"
          accessibilityHint="Goes back to edit your number"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/login'))}
          style={type.bodyStrong}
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
        <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.problem}>
          {problem}
        </Text>
      ) : null}

      <View style={styles.resend}>
        <Text style={styles.resendText}>Didn’t get it? </Text>
        {secondsLeft > 0 ? (
          <Text style={styles.resendTime}>Resend in 0:{String(secondsLeft).padStart(2, '0')}</Text>
        ) : (
          <TextLink label="Resend" onPress={resend} style={type.buttonSmall} />
        )}
      </View>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  sent: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', marginTop: 10 },
  sentText: { ...type.body, color: colors.soft },
  number: { ...type.bodyStrong, color: colors.soft },
  boxes: { marginTop: 28 },
  problem: { ...type.label, marginTop: 12, color: colors.signalText },
  resend: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', marginTop: 16 },
  resendText: { ...type.stop, color: colors.muted },
  resendTime: { ...type.buttonSmall, fontVariant: ['tabular-nums'], color: colors.ink },
});
