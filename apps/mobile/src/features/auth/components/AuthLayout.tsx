import { useRouter, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { typeFor } from '@/theme/hindi';
import { colors, space, type } from '@/theme/tokens';

const FOOTER_BOTTOM = 30;

type AuthLayoutProps = {
  title: string;
  /** Where the back button leads when this is the first screen, e.g. after a deep link. */
  backTo: Href;
  children: ReactNode;
  /** Stays above the keyboard. */
  footer: ReactNode;
};

export function AuthLayout({ title, backTo, children, footer }: AuthLayoutProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.screen}>
      <StatusBar style="dark" />
      <View style={[styles.header, { marginTop: insets.top }]}>
        <IconButton
          icon="back"
          accessibilityLabel={t('auth.back')}
          onPress={() => (router.canGoBack() ? router.back() : router.replace(backTo))}
        />
      </View>
      <ScrollView
        alwaysBounceVertical={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
        <Text accessibilityRole="header" style={[typeFor(type.display, title), styles.title]}>
          {title}
        </Text>
        {children}
      </ScrollView>
      <View
        style={[
          styles.footer,
          { paddingBottom: Math.max(insets.bottom + space[3], FOOTER_BOTTOM) },
        ]}
      >
        {footer}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  header: { paddingTop: 8, paddingLeft: 14, alignItems: 'flex-start' },
  content: { paddingTop: 24, paddingHorizontal: space[6], paddingBottom: space[4] },
  title: { color: colors.ink },
  footer: { paddingTop: space[2], paddingHorizontal: space[6] },
});
