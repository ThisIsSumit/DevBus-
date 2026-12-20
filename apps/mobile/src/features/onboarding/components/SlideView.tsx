import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { FadeRise } from '@/components/motion';
import { durations } from '@/theme/motion';
import { colors, space, type } from '@/theme/tokens';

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
  const { Scene, title, body, bodyWidth, hindi } = slide;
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
              <Text accessibilityRole="header" style={styles.title}>
                {title}
              </Text>
            </FadeRise>
            <FadeRise delay={durations.stagger * 2} style={[styles.body, { maxWidth: bodyWidth }]}>
              <Text style={styles.bodyText}>{body}</Text>
            </FadeRise>
            <FadeRise delay={durations.stagger * 3} style={styles.hindi}>
              <Text style={styles.hindiText}>{hindi}</Text>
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
  title: { ...type.display, color: colors.ink },
  body: { marginTop: 10 },
  bodyText: { ...type.lead, color: colors.soft },
  hindi: { marginTop: 8 },
  hindiText: { ...type.hindiLead, color: colors.pine },
});
