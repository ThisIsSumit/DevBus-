import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui';
import { colors, type } from '@/theme/tokens';

import { authService } from '../api';
import { AuthLayout } from '../components/AuthLayout';
import { PhoneField } from '../components/PhoneField';
import { TextLink } from '../components/TextLink';
import { errorMessage } from '../errorMessage';
import { useFinishAuth } from '../hooks/useFinishAuth';
import { useMounted } from '../hooks/useMounted';
import { phoneProblem } from '../phoneNumber';

export function PhoneScreen() {
  const router = useRouter();
  /** The bus to go back to, if any. */
  const params = useLocalSearchParams();
  const finish = useFinishAuth();
  const mounted = useMounted();
  const [digits, setDigits] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const change = (next: string) => {
    if (sending) return;
    setDigits(next);
    setProblem(null);
  };

  const send = async () => {
    if (sending) return;
    const invalid = phoneProblem(digits);
    setProblem(invalid);
    if (invalid) return;

    setSending(true);
    try {
      await authService.sendCode(digits);
      if (mounted.current)
        router.push({ pathname: '/login', params: { ...params, phone: digits } });
    } catch (error) {
      setProblem(errorMessage(error));
    } finally {
      setSending(false);
    }
  };

  return (
    <AuthLayout
      title="What's your number?"
      backTo="/welcome"
      footer={
        <>
          <Button label={sending ? 'Sending…' : 'Send code'} disabled={sending} onPress={send} />
          <View style={styles.guest}>
            <TextLink
              label="Continue as guest"
              accessibilityHint="Opens the app without signing in"
              onPress={() => finish(false)}
              style={type.item}
            />
          </View>
        </>
      }
    >
      <Text style={styles.body}>
        We&apos;ll send a 6-digit code. Your number is never shown to other riders.
      </Text>
      <View style={styles.field}>
        <PhoneField digits={digits} onChange={change} onSubmit={send} invalid={problem !== null} />
      </View>
      {problem ? (
        <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.problem}>
          {problem}
        </Text>
      ) : null}
      <Text style={styles.terms}>By continuing you agree to the Terms and Privacy Policy.</Text>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  body: { ...type.body, marginTop: 10, color: colors.soft },
  field: { marginTop: 28 },
  problem: { ...type.label, marginTop: 10, color: colors.signalText },
  terms: { ...type.stopTime, marginTop: 12, letterSpacing: -0.2, color: colors.muted },
  guest: { alignItems: 'center', marginTop: 21, marginBottom: 11 },
});
