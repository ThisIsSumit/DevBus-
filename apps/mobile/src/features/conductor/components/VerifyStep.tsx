import { PIN_LENGTH, type Route } from '@devbus/shared';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { CodeBoxes } from '@/features/auth/components/CodeBoxes';
import { useMounted } from '@/features/auth/hooks/useMounted';
import { haptics } from '@/lib/haptics';
import { typeFor } from '@/theme/hindi';
import { durations } from '@/theme/motion';
import { colors, type } from '@/theme/tokens';

import { ConductorError, conductorService } from '../api';

import { RoutePicker } from './RoutePicker';

/** How long a wrong PIN stays visible before the boxes empty: the shake, then a moment. */
const CLEAR_AFTER = durations.shake * 7 + 250;

type VerifyStepProps = {
  routes: Route[];
  /** Picked last time. Otherwise the first route. */
  routeId?: string;
  onVerified: (routeId: string) => void;
};

export function VerifyStep({ routes, routeId, onVerified }: VerifyStepProps) {
  const { t } = useTranslation();
  const mounted = useMounted();
  const [pin, setPin] = useState('');
  const [picked, setPicked] = useState<Route>();
  const [problem, setProblem] = useState<'short' | ConductorError['reason'] | 'failed'>();
  const [rejected, setRejected] = useState(false);
  const [shakes, setShakes] = useState(0);
  const [checking, setChecking] = useState(false);
  /** Blocks a second request before the state above has updated. */
  const busy = useRef(false);

  useEffect(() => {
    if (!rejected) return;
    const timer = setTimeout(() => {
      setPin('');
      setRejected(false);
    }, CLEAR_AFTER);
    return () => clearTimeout(timer);
  }, [rejected]);

  const route = picked ?? routes.find(({ id }) => id === routeId) ?? routes[0];
  if (!route) return null;

  const verify = async () => {
    if (busy.current || rejected) return;
    if (pin.length < PIN_LENGTH) {
      setProblem('short');
      return;
    }
    busy.current = true;
    setChecking(true);
    setProblem(undefined);
    try {
      await conductorService.verify({ pin, routeId: route.id });
      if (!mounted.current) return;
      haptics.success();
      onVerified(route.id);
    } catch (error) {
      if (!mounted.current) return;
      if (error instanceof ConductorError) {
        setProblem(error.reason);
        setRejected(true);
        setShakes((count) => count + 1);
        haptics.error();
      } else {
        setProblem('failed');
      }
    } finally {
      busy.current = false;
      setChecking(false);
    }
  };

  const change = (next: string) => {
    if (busy.current || rejected) return;
    setPin(next);
    setProblem(undefined);
  };

  const title = t('conductor.pledge');
  const intro = t('conductor.intro');
  const message = problem && t(`conductor.problem.${problem}`, { n: PIN_LENGTH });

  return (
    <View>
      <Text accessibilityRole="header" style={[typeFor(type.pledge, title), styles.title]}>
        {title}
      </Text>
      <Text style={[typeFor(type.consentBody, intro), styles.intro]}>{intro}</Text>
      <View style={styles.pin}>
        <CodeBoxes
          masked
          length={PIN_LENGTH}
          accessibilityLabel={t('conductor.pin')}
          code={pin}
          onChange={change}
          onSubmit={() => void verify()}
          invalid={rejected}
          shakes={shakes}
        />
      </View>
      {message ? (
        <Text
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={[typeFor(type.label, message), styles.problem]}
        >
          {message}
        </Text>
      ) : null}
      <View style={styles.route}>
        <RoutePicker routes={routes} value={route} onChange={setPicked} />
      </View>
      <Button
        label={t(checking ? 'conductor.checking' : 'conductor.verify')}
        disabled={checking}
        onPress={() => void verify()}
        style={styles.button}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  title: { color: colors.ink },
  intro: { marginTop: 15, color: colors.soft },
  pin: { marginTop: 17 },
  problem: { marginTop: 10, color: colors.signalText },
  route: { marginTop: 16 },
  button: { marginTop: 24 },
});
