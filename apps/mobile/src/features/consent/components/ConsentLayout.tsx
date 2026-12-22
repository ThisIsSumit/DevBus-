import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, LanguageToggle } from '@/components/ui';
import { Text, useTextScale } from '@/components/ui/Text';
import { typeFor } from '@/theme/hindi';
import { colors, minTouchTarget, space, type } from '@/theme/tokens';

import { HillScene } from './HillScene';

const FOOTER_BOTTOM = 25;
/** Keeps the illustration from filling a tablet. */
const MAX_SCENE_WIDTH = 460;
/** Below this the bus no longer fits. */
const MIN_SCENE_HEIGHT = 100;
const HEADER = 56;
const FOOTER = 113;
/** From the illustration down to the last promise, in English. */
const TEXT = 330;

type Action = { label: string; onPress: () => void };

type ConsentLayoutProps = {
  bus: boolean;
  title: string;
  body: string;
  /** PromiseRows. */
  children: ReactNode;
  primary: Action;
  secondary: Action;
};

export function ConsentLayout({
  bus,
  title,
  body,
  children,
  primary,
  secondary,
}: ConsentLayoutProps) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const fontScale = useTextScale();
  const footerBottom = Math.max(insets.bottom + space[2], FOOTER_BOTTOM);

  // Every promise should be in view before the button is tapped, so the illustration gives way.
  const room = height - insets.top - HEADER - TEXT * fontScale - FOOTER - footerBottom;

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text style={styles.brand}>DevBus</Text>
        <LanguageToggle />
      </View>
      <ScrollView alwaysBounceVertical={false} contentContainerStyle={styles.content}>
        <View style={styles.scene}>
          <HillScene
            width={Math.min(width - 2 * space[4], MAX_SCENE_WIDTH)}
            maxHeight={Math.max(room, MIN_SCENE_HEIGHT)}
            bus={bus}
          />
        </View>
        <Text accessibilityRole="header" style={[typeFor(type.hero, title), styles.title]}>
          {title}
        </Text>
        <Text style={[typeFor(type.consentBody, body), styles.body]}>{body}</Text>
        <View style={styles.rows}>{children}</View>
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: footerBottom }]}>
        <Button size={54} label={primary.label} onPress={primary.onPress} />
        <Pressable
          accessibilityRole="button"
          onPress={secondary.onPress}
          style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}
        >
          <Text style={[typeFor(type.item, secondary.label), styles.secondaryLabel]}>
            {secondary.label}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  header: {
    minHeight: HEADER,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space[4],
  },
  brand: { ...type.brandTight, color: colors.ink },
  content: { paddingBottom: space[4] },
  scene: { alignItems: 'center' },
  title: { marginTop: 22, paddingHorizontal: space[5], color: colors.ink },
  body: { marginTop: 8, paddingHorizontal: space[5], color: colors.soft },
  rows: { gap: 15, marginTop: 19, paddingHorizontal: space[5] },
  footer: { paddingTop: space[2], paddingHorizontal: space[5] },
  secondary: {
    minHeight: minTouchTarget,
    alignSelf: 'center',
    justifyContent: 'center',
    marginTop: 7,
    paddingHorizontal: space[3],
  },
  pressed: { opacity: 0.6 },
  secondaryLabel: { color: colors.pine, textAlign: 'center' },
});
