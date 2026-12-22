import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import { FadeRise } from '@/components/motion';
import { Text } from '@/components/ui/Text';
import { useLanguage } from '@/i18n';
import { typeFor } from '@/theme/hindi';
import { durations } from '@/theme/motion';
import { colors, fonts, space, type } from '@/theme/tokens';

import type { Slide } from '../slides';
import { SCENE } from './scene';

type SlideViewProps = {
  slide: Slide;
  width: number;
  /** Illustration size relative to the design. */
  scale: number;
  /** On screen and current, or still sliding out of view. */
  playing: boolean;
  /** The slide screen readers should see. */
  current: boolean;
};

export function SlideView({ slide, width, scale, playing, current }: SlideViewProps) {
  const { t } = useTranslation();
  const language = useLanguage();
  const { Scene, key, bodyWidth } = slide;
  const title = t(`onboarding.${key}.title`);
  const body = t(`onboarding.${key}.body`);
  // The short line under the body is in the other language: Hindi under English, as in the PNG.
  const other = language === 'hi' ? 'en' : 'hi';
  const accent = t(`onboarding.${key}.accent`, { lng: other });
  return (
    <View
      accessibilityElementsHidden={!current}
      importantForAccessibility={current ? 'auto' : 'no-hide-descendants'}
      aria-hidden={!current}
      style={{ width }}
    >
      <ScrollView
        alwaysBounceVertical={false}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          aria-hidden
          style={[styles.scene, { width: SCENE.width * scale, height: SCENE.height * scale }]}
        >
          <View style={{ transform: [{ scale }] }}>
            <Scene playing={playing} />
          </View>
        </View>
        {playing ? (
          <View style={styles.text}>
            <FadeRise delay={durations.stagger}>
              <Text accessibilityRole="header" style={[typeFor(type.display, title), styles.title]}>
                {title}
              </Text>
            </FadeRise>
            <FadeRise
              delay={durations.stagger * 2}
              style={[styles.body, language === 'en' && { maxWidth: bodyWidth }]}
            >
              <Text style={[typeFor(type.lead, body), styles.bodyText]}>{body}</Text>
            </FadeRise>
            <FadeRise delay={durations.stagger * 3} style={styles.accent}>
              <Text style={other === 'hi' ? styles.hindiText : styles.englishText}>{accent}</Text>
            </FadeRise>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingTop: 15, paddingBottom: space[4] },
  scene: { alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
  text: { marginTop: 23, paddingHorizontal: 28 },
  title: { color: colors.ink },
  body: { marginTop: 10 },
  bodyText: { color: colors.soft },
  accent: { marginTop: 8 },
  hindiText: { ...type.hindiLead, color: colors.pine },
  englishText: { ...type.hindiLead, fontFamily: fonts.semiBold, color: colors.pine },
});
