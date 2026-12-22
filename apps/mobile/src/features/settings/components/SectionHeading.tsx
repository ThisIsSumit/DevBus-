import { StyleSheet } from 'react-native';

import { Text } from '@/components/ui/Text';
import { typeFor } from '@/theme/hindi';
import { colors, type } from '@/theme/tokens';

/** The overline above a group of cards, as on the Alerts tab. */
export function SectionHeading({ text }: { text: string }) {
  return (
    <Text accessibilityRole="header" style={[typeFor(type.overline, text), styles.heading]}>
      {text}
    </Text>
  );
}

const styles = StyleSheet.create({
  heading: { marginTop: 18, marginBottom: 15, color: colors.muted },
});
