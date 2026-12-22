import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui';
import { Text, useTextScale } from '@/components/ui/Text';
import { markOnboardingDone } from '@/lib/onboarding';
import { typeFor } from '@/theme/hindi';
import { colors, minTouchTarget, space, type } from '@/theme/tokens';

import { SCENE } from '../components/scene';
import { SlideView } from '../components/SlideView';
import { StepDots } from '../components/StepDots';
import { useSlidePager } from '../hooks/useSlidePager';
import { slides } from '../slides';

const DESIGN_WIDTH = 390;
const HEADER = 56;
const FOOTER = 56;
const FOOTER_BOTTOM = 30;
/** Gaps around the illustration, and the text below it when the title takes two lines. */
const SLIDE_GAPS = 15 + 23 + space[4];
const SLIDE_TEXT = 166;
/** Below the design width the body wraps to a third line. */
const EXTRA_LINE = type.lead.lineHeight;
/** Lines of title that SLIDE_TEXT allows for. */
const TITLE_LINES = 2;

export function OnboardingScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const fontScale = useTextScale();
  const { position, page, leaving, gesture, goTo } = useSlidePager(slides.length, width);

  const isLast = page === slides.length - 1;
  const skip = t('onboarding.skip');
  const footerBottom = Math.max(insets.bottom + space[3], FOOTER_BOTTOM);

  // Short phones get a smaller illustration, so the text still fits above the button.
  // Hindi titles have taller lines, so their marks are not cut off.
  const taller =
    typeFor(type.display, t('onboarding.alert.title')).lineHeight - type.display.lineHeight;
  const text =
    (SLIDE_TEXT + TITLE_LINES * taller + (width < DESIGN_WIDTH ? EXTRA_LINE : 0)) * fontScale;
  const room = height - insets.top - HEADER - SLIDE_GAPS - text - FOOTER - footerBottom;
  const scale = Math.min(Math.max(Math.min(width / DESIGN_WIDTH, room / SCENE.height), 0.6), 1.3);

  const finish = () => {
    markOnboardingDone();
    router.push('/login');
  };

  const stripStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -position.get() * width }],
  }));

  return (
    <GestureHandlerRootView style={[styles.screen, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <Text style={styles.brand}>DevBus</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityHint={t('onboarding.skipHint')}
          onPress={finish}
          style={({ pressed }) => [styles.skip, pressed && styles.pressed]}
        >
          <Text style={[typeFor(type.item, skip), styles.skipText]}>{skip}</Text>
        </Pressable>
      </View>

      <GestureDetector gesture={gesture}>
        <View style={styles.viewport}>
          <Animated.View style={[styles.strip, stripStyle]}>
            {slides.map((slide, index) => (
              <SlideView
                key={slide.key}
                slide={slide}
                width={width}
                scale={scale}
                playing={index === page || index === leaving}
                current={index === page}
              />
            ))}
          </Animated.View>
        </View>
      </GestureDetector>

      <View style={[styles.footer, { marginBottom: footerBottom }]}>
        <StepDots count={slides.length} page={page} position={position} />
        <Button
          label={isLast ? t('onboarding.start') : t('onboarding.next')}
          variant={isLast ? 'saffron' : 'primary'}
          shape="pill"
          iconRight={isLast ? undefined : 'arrowRight'}
          onPress={isLast ? finish : () => goTo(page + 1)}
        />
      </View>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  header: {
    height: HEADER,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: space[5],
    paddingRight: space[4],
  },
  brand: { ...type.brand, color: colors.ink },
  skip: {
    minHeight: minTouchTarget,
    justifyContent: 'center',
    paddingTop: 2,
    paddingHorizontal: space[3],
  },
  pressed: { opacity: 0.6 },
  skipText: { color: colors.pine },
  viewport: { flex: 1, overflow: 'hidden' },
  strip: { flex: 1, flexDirection: 'row' },
  footer: {
    minHeight: FOOTER,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space[6],
  },
});
