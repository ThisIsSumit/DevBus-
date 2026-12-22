import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { typeFor } from '@/theme/hindi';
import { colors, type } from '@/theme/tokens';

import { authService } from '../api';
import { AuthLayout } from '../components/AuthLayout';
import { PhoneField } from '../components/PhoneField';
import { TextLink } from '../components/TextLink';
import { errorProblem, type ErrorProblem } from '../errorMessage';
import { useFinishAuth } from '../hooks/useFinishAuth';
import { useMounted } from '../hooks/useMounted';
import { phoneProblem, type PhoneProblem } from '../phoneNumber';

export function PhoneScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  /** The bus to go back to, if any. */
  const params = useLocalSearchParams();
  const finish = useFinishAuth();
  const mounted = useMounted();
  const [digits, setDigits] = useState('');
  /** Kept as a key, so it changes language with the rest of the screen. */
  const [problem, setProblem] = useState<PhoneProblem | ErrorProblem | null>(null);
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
      setProblem(errorProblem(error));
    } finally {
      setSending(false);
    }
  };

  const body = t('auth.phoneBody');
  const message = problem ? t(`auth.problem.${problem}`) : '';
  const terms = t('auth.terms');
  const guest = t('auth.guest');

  return (
    <AuthLayout
      title={t('auth.phoneTitle')}
      backTo="/welcome"
      footer={
        <>
          <Button
            label={sending ? t('auth.sending') : t('auth.send')}
            disabled={sending}
            onPress={send}
          />
          <View style={styles.guest}>
            <TextLink
              label={guest}
              accessibilityHint={t('auth.guestHint')}
              onPress={() => finish(false)}
              style={typeFor(type.item, guest)}
            />
          </View>
        </>
      }
    >
      <Text style={[typeFor(type.body, body), styles.body]}>{body}</Text>
      <View style={styles.field}>
        <PhoneField digits={digits} onChange={change} onSubmit={send} invalid={problem !== null} />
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
      <Text style={[typeFor({ ...type.stopTime, letterSpacing: -0.2 }, terms), styles.terms]}>
        {terms}
      </Text>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  body: { marginTop: 10, color: colors.soft },
  field: { marginTop: 28 },
  problem: { marginTop: 10, color: colors.signalText },
  terms: { marginTop: 12, color: colors.muted },
  guest: { alignItems: 'center', marginTop: 21, marginBottom: 11 },
});
