import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { FadeRise } from '@/components/motion';
import { isOnboardingDone } from '@/lib/onboarding';
import { colors, type } from '@/theme/tokens';

import { HillRoad } from '../components/HillRoad';
import { LoadingDots } from '../components/LoadingDots';
import { PinLogo } from '../components/PinLogo';
import { REDUCED_HOLD, timeline } from '../timeline';

/** Top of the pin as a share of screen height: 175 of 844 pt. */
const LOGO_TOP = 175 / 844;

export function SplashScreen() {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const { height } = useWindowDimensions();

  useEffect(() => {
    const timer = setTimeout(
      () => router.replace(isOnboardingDone() ? '/home' : '/welcome'),
      reduceMotion ? REDUCED_HOLD : timeline.end,
    );
    return () => clearTimeout(timer);
  }, [reduceMotion, router]);

  return (
    <View
      accessible
      accessibilityLabel="DevBus. Every hill bus, live. Loading"
      style={styles.screen}
    >
      <StatusBar style="light" />
      <HillRoad />
      <View style={[styles.brand, { paddingTop: height * LOGO_TOP }]}>
        <PinLogo />
        <FadeRise delay={timeline.name} style={styles.name}>
          <Text style={styles.nameText}>DevBus</Text>
        </FadeRise>
        <FadeRise delay={timeline.hindi} style={styles.hindi}>
          <Text style={styles.hindiText}>हर बस, लाइव।</Text>
        </FadeRise>
        <FadeRise delay={timeline.english} style={styles.english}>
          <Text style={styles.englishText}>Every hill bus, live.</Text>
        </FadeRise>
        <FadeRise delay={timeline.dots} style={styles.dots}>
          <LoadingDots />
        </FadeRise>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, overflow: 'hidden', backgroundColor: colors.pine },
  brand: { alignItems: 'center' },
  name: { marginTop: 29 },
  nameText: { ...type.wordmark, color: colors.surface },
  hindi: { marginTop: 4 },
  hindiText: { ...type.hindiTagline, color: colors.onPineMuted },
  english: { marginTop: 4 },
  englishText: { ...type.stop, color: colors.onPineMuted },
  dots: { marginTop: 23 },
});
