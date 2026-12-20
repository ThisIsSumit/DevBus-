import { Pressable, StyleSheet, Text, View } from 'react-native';

import { setLanguage, useLanguage, type Language } from '@/i18n';
import { haptics } from '@/lib/haptics';
import { colors, minTouchTarget, radii, type } from '@/theme/tokens';

const PILL_HEIGHT = 38;
const PADDING = 3;

const options = [
  { language: 'en', label: 'EN', name: 'English', style: type.language },
  { language: 'hi', label: 'हिंदी', name: 'हिंदी', style: type.languageHindi },
] as const satisfies readonly { language: Language; label: string; name: string; style: object }[];

export function LanguageToggle() {
  const current = useLanguage();

  const select = (language: Language) => {
    if (language === current) return;
    haptics.selection();
    setLanguage(language);
  };

  return (
    <View accessibilityRole="radiogroup" style={styles.group}>
      <View style={styles.pill} />
      {options.map(({ language, label, name, style }) => (
        <Pressable
          key={language}
          accessibilityRole="radio"
          accessibilityLabel={name}
          accessibilityLanguage={language}
          accessibilityState={{ checked: language === current }}
          onPress={() => select(language)}
          style={[styles.option, language === 'en' ? styles.first : styles.last]}
        >
          <View style={[styles.segment, language === current && styles.selected]}>
            <Text
              maxFontSizeMultiplier={1.3}
              style={[style, styles.label, language === 'hi' && styles.labelHindi]}
            >
              {label}
            </Text>
          </View>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  // Each half is 44 pt tall and reaches the pill's outer edge; the pill drawn behind is 38.
  group: { flexDirection: 'row', minHeight: minTouchTarget },
  pill: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: (minTouchTarget - PILL_HEIGHT) / 2,
    bottom: (minTouchTarget - PILL_HEIGHT) / 2,
    borderRadius: radii.pill,
    backgroundColor: colors.well,
  },
  option: {
    minWidth: minTouchTarget,
    paddingVertical: (minTouchTarget - PILL_HEIGHT) / 2 + PADDING,
  },
  first: { paddingLeft: PADDING },
  last: { paddingRight: PADDING },
  segment: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: radii.pill,
  },
  selected: { backgroundColor: colors.surface },
  label: { color: colors.ink },
  // Devanagari hangs from a line near the top, so it looks too high when centred.
  labelHindi: { marginTop: 2 },
});
