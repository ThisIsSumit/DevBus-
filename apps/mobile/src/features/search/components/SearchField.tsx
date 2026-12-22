import { useState, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type TextInputInstance } from 'react-native';

import { Icon, IconButton } from '@/components/ui';
import { TextInput } from '@/components/ui/Text';
import { typeFor } from '@/theme/hindi';
import { colors, radii, type } from '@/theme/tokens';

type SearchFieldProps = {
  ref: Ref<TextInputInstance>;
  value: string;
  onChange: (text: string) => void;
  onMic: () => void;
};

export function SearchField({ ref, value, onChange, onMic }: SearchFieldProps) {
  const { t } = useTranslation();
  const [focused, setFocused] = useState(true);
  const placeholder = t('home.search');

  return (
    <View style={[styles.field, { borderColor: focused ? colors.pine : colors.control }]}>
      <Icon name="search" color={colors.pine} size={19} />
      <TextInput
        ref={ref}
        autoFocus
        accessibilityLabel={t('search.label')}
        autoCorrect={false}
        autoCapitalize="words"
        returnKeyType="search"
        maxLength={60}
        placeholder={placeholder}
        placeholderTextColor={colors.placeholder}
        selectionColor={colors.pine}
        cursorColor={colors.pine}
        value={value}
        onChangeText={onChange}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[
          styles.input,
          { fontFamily: typeFor(type.searchInput, value || placeholder).fontFamily },
        ]}
      />
      <IconButton
        icon="mic"
        variant="mint"
        size={32}
        iconSize={16}
        color={colors.pine}
        accessibilityLabel={t('search.mic')}
        onPress={onMic}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    flex: 1,
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    borderWidth: 2,
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  // No lineHeight: iOS would push the typed text off centre.
  input: {
    ...type.searchInput,
    lineHeight: undefined,
    flex: 1,
    alignSelf: 'stretch',
    minWidth: 0,
    paddingVertical: 0,
    paddingHorizontal: 0,
    color: colors.ink,
  },
});
