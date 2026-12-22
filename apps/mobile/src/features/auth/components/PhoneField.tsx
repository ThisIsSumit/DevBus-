import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Text, TextInput } from '@/components/ui/Text';
import { colors, radii, type } from '@/theme/tokens';

import { formatPhone, toDigits } from '../phoneNumber';

type PhoneFieldProps = {
  /** Up to 10 digits, unformatted. */
  digits: string;
  onChange: (digits: string) => void;
  onSubmit: () => void;
  invalid: boolean;
};

export function PhoneField({ digits, onChange, onSubmit, invalid }: PhoneFieldProps) {
  const { t } = useTranslation();
  const [focused, setFocused] = useState(false);
  const borderColor = invalid ? colors.signal : focused ? colors.pine : colors.control;

  return (
    <View style={[styles.field, { borderColor }]}>
      <View accessible accessibilityLabel={t('auth.prefix')} style={styles.prefix}>
        <Text style={styles.prefixText}>+91</Text>
      </View>
      <TextInput
        autoFocus
        accessibilityLabel={t('auth.number')}
        autoComplete="tel-national"
        textContentType="telephoneNumber"
        keyboardType="number-pad"
        returnKeyType="done"
        placeholder="98765 43210"
        placeholderTextColor={colors.placeholder}
        selectionColor={colors.pine}
        cursorColor={colors.pine}
        value={formatPhone(digits)}
        onChangeText={(text) => onChange(toDigits(text))}
        onSubmitEditing={onSubmit}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={styles.input}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    minHeight: 66,
    flexDirection: 'row',
    overflow: 'hidden',
    borderWidth: 2,
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  prefix: {
    width: 79,
    alignItems: 'center',
    justifyContent: 'center',
    borderRightWidth: 1,
    borderRightColor: colors.line,
  },
  prefixText: { ...type.prefix, color: colors.ink },
  // No lineHeight: iOS would push the typed text off centre.
  input: {
    ...type.phone,
    lineHeight: undefined,
    flex: 1,
    minWidth: 0,
    paddingVertical: 0,
    paddingHorizontal: 16,
    color: colors.ink,
  },
});
