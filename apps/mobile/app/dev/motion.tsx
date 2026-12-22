import { Unmatched } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Rect } from 'react-native-svg';

import {
  AnimatedPressable,
  DrawPath,
  FadeRise,
  PopIn,
  PulseRing,
  RollingNumber,
  Stagger,
  usePressScale,
  Wiggle,
} from '@/components/motion';
import { Text } from '@/components/ui/Text';
import { colors, minTouchTarget, radii, space, type } from '@/theme/tokens';

/** Development builds only; in production the route behaves as if it does not exist. */
export default function DevMotionRoute() {
  return __DEV__ ? <MotionGallery /> : <Unmatched />;
}

function MotionGallery() {
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + space[6], paddingBottom: insets.bottom + space[6] },
      ]}
    >
      <Text style={styles.title}>Motion</Text>
      <Text style={styles.note}>
        Reduce Motion is {reduceMotion ? 'on: nothing below should move.' : 'off.'} Restart the app
        after changing it.
      </Text>

      <ReplayDemo name="PulseRing" note="1.6 s loop, second ring delayed 800 ms">
        {(run) => (
          <PulseRing key={run} color={colors.saffron} size={36}>
            <PulseRing color={colors.saffron} size={36} delay={800}>
              <View style={styles.bus} />
            </PulseRing>
          </PulseRing>
        )}
      </ReplayDemo>

      <ReplayDemo name="FadeRise" note="Rises 18 px and fades in">
        {(run) => (
          <FadeRise key={run} style={styles.fill}>
            <Row label="Hamirpur Bus Stand" />
          </FadeRise>
        )}
      </ReplayDemo>

      <ReplayDemo name="Stagger" note="60 ms between rows">
        {(run) => (
          <Stagger key={run} style={styles.list}>
            <Row label="From Una" />
            <Row label="From Dharamshala" />
            <Row label="To Chandigarh" />
            <Row label="To Shimla" />
          </Stagger>
        )}
      </ReplayDemo>

      <ReplayDemo name="PopIn" note="Scale 0.5, 1.08, 1">
        {(run) => (
          <PopIn key={run} style={styles.badge}>
            <Text style={styles.badgeText}>14</Text>
          </PopIn>
        )}
      </ReplayDemo>

      <CountdownDemo />
      <MinutesDemo />

      <ReplayDemo name="DrawPath" note="A route, then a check">
        {(run) => (
          <Svg key={run} width={240} height={72} viewBox="0 0 240 72">
            <DrawPath
              d="M8 60 C60 60 70 14 120 22 S180 54 196 20"
              stroke={colors.pine}
              strokeWidth={4}
              strokeLinecap="round"
            />
            <DrawPath
              d="M204 40 L214 50 L232 28"
              delay={900}
              duration={300}
              stroke={colors.pine}
              strokeWidth={4}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        )}
      </ReplayDemo>

      <ReplayDemo name="Wiggle" note="Shakes when its trigger changes">
        {(run) => (
          <Wiggle trigger={run}>
            <Bell />
          </Wiggle>
        )}
      </ReplayDemo>

      <PressDemo />
    </ScrollView>
  );
}

function ReplayDemo({
  name,
  note,
  children,
}: {
  name: string;
  note: string;
  children: (run: number) => ReactNode;
}) {
  const [run, setRun] = useState(0);
  return (
    <Demo
      name={name}
      note={note}
      actions={<Button label="Replay" hint={name} onPress={() => setRun(run + 1)} />}
    >
      {children(run)}
    </Demo>
  );
}

const COUNTDOWN_START = 10 * 60 + 2;

function CountdownDemo() {
  const reduceMotion = useReducedMotion();
  const [run, setRun] = useState(0);
  const [seconds, setSeconds] = useState(COUNTDOWN_START);

  useEffect(() => {
    if (reduceMotion) return;
    const timer = setInterval(() => setSeconds((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(timer);
  }, [reduceMotion, run]);

  const replay = () => {
    setSeconds(COUNTDOWN_START);
    setRun(run + 1);
  };

  return (
    <Demo
      name="RollingNumber"
      note="Countdown with equal-width digits"
      actions={<Button label="Replay" hint="RollingNumber countdown" onPress={replay} />}
    >
      <RollingNumber value={formatClock(seconds)} tabular style={[type.eta, styles.ink]} />
    </Demo>
  );
}

function MinutesDemo() {
  const [minutes, setMinutes] = useState(9);
  return (
    <Demo
      name="RollingNumber"
      note="Up rolls up, down rolls down"
      actions={
        <>
          <Button label="−1" hint="One minute less" onPress={() => setMinutes(minutes - 1)} />
          <Button label="+1" hint="One minute more" onPress={() => setMinutes(minutes + 1)} />
        </>
      }
    >
      <RollingNumber value={Math.max(0, minutes)} style={[type.minutes, styles.ink]} />
    </Demo>
  );
}

function PressDemo() {
  const press = usePressScale();
  return (
    <Demo name="usePressScale" note="Press and hold: scales to 0.97">
      <AnimatedPressable
        accessibilityRole="button"
        {...press.handlers}
        style={[styles.primary, press.style]}
      >
        <Text style={styles.primaryText}>Set alert</Text>
      </AnimatedPressable>
    </Demo>
  );
}

function Demo({
  name,
  note,
  actions,
  children,
}: {
  name: string;
  note: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <View style={styles.demo}>
      <View style={styles.header}>
        <View style={styles.heading}>
          <Text style={styles.name}>{name}</Text>
          <Text style={styles.note}>{note}</Text>
        </View>
        {actions}
      </View>
      <View style={styles.stage}>{children}</View>
    </View>
  );
}

function Button({ label, hint, onPress }: { label: string; hint: string; onPress: () => void }) {
  const press = usePressScale();
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${hint}`}
      onPress={onPress}
      {...press.handlers}
      style={[styles.button, press.style]}
    >
      <Text style={styles.buttonText}>{label}</Text>
    </AnimatedPressable>
  );
}

function Row({ label }: { label: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.name}>{label}</Text>
    </View>
  );
}

function Bell() {
  return (
    <Svg width={40} height={40} viewBox="0 0 24 24">
      <Path
        d="M5 17 C7 15 7 13 7 10 A5 5 0 0 1 17 10 C17 13 17 15 19 17 Z"
        fill="none"
        stroke={colors.pine}
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
      <Rect x={10.5} y={19} width={3} height={1.8} rx={0.9} fill={colors.pine} />
    </Svg>
  );
}

function formatClock(seconds: number) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  content: { paddingHorizontal: space[4], gap: space[4] },
  title: { ...type.title, color: colors.ink },
  ink: { color: colors.ink },
  note: { ...type.meta, color: colors.muted },
  demo: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radii.card,
    padding: space[4],
    gap: space[4],
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  heading: { flex: 1 },
  name: { ...type.item, color: colors.ink },
  stage: { minHeight: 104, alignItems: 'center', justifyContent: 'center' },
  fill: { alignSelf: 'stretch' },
  list: { alignSelf: 'stretch', gap: space[2] },
  row: {
    backgroundColor: colors.paper,
    borderRadius: radii.control,
    paddingHorizontal: space[4],
    paddingVertical: space[3],
  },
  bus: { width: 36, height: 36, borderRadius: radii.pill, backgroundColor: colors.saffron },
  badge: {
    width: 64,
    height: 64,
    borderRadius: radii.pill,
    backgroundColor: colors.mint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { ...type.title, color: colors.pineDark },
  button: {
    minHeight: minTouchTarget,
    minWidth: minTouchTarget,
    paddingHorizontal: space[4],
    borderRadius: radii.pill,
    backgroundColor: colors.mint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { ...type.link, color: colors.pineDark },
  primary: {
    alignSelf: 'stretch',
    minHeight: 54,
    borderRadius: radii.control,
    backgroundColor: colors.pine,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: { ...type.button, color: colors.surface },
});
