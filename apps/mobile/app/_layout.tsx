import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { BricolageGrotesque_800ExtraBold } from '@expo-google-fonts/bricolage-grotesque/800ExtraBold';
import { Manrope_400Regular } from '@expo-google-fonts/manrope/400Regular';
import { Manrope_600SemiBold } from '@expo-google-fonts/manrope/600SemiBold';
import { Manrope_700Bold } from '@expo-google-fonts/manrope/700Bold';
import { Manrope_800ExtraBold } from '@expo-google-fonts/manrope/800ExtraBold';
import { NotoSansDevanagari_400Regular } from '@expo-google-fonts/noto-sans-devanagari/400Regular';
import { NotoSansDevanagari_600SemiBold } from '@expo-google-fonts/noto-sans-devanagari/600SemiBold';
import { NotoSansDevanagari_700Bold } from '@expo-google-fonts/noto-sans-devanagari/700Bold';
import { QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { router, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useReducedMotion } from 'react-native-reanimated';

import '@/i18n';
import { BehindSheets } from '@/components/ui/ScreenReaderLayer';
import { AlertCenter } from '@/features/alerts/components/AlertCenter';
import { OfflineCenter } from '@/features/offline/components/OfflineCenter';
import { OfflineFrame } from '@/features/offline/components/OfflineFrame';
import { OnBusDialog } from '@/features/sharing/components/OnBusDialog';
import { SharingCenter } from '@/features/sharing/components/SharingCenter';
import { queryClient } from '@/lib/queryClient';
import { colors } from '@/theme/tokens';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

if (__DEV__) {
  // Shake the phone, or press "m" in the terminal of the dev server.
  import('expo-dev-client')
    .then(({ registerDevMenuItems }) =>
      registerDevMenuItems([
        {
          name: 'Replay a trip',
          callback: () => router.push('/dev/replay'),
          shouldCollapse: true,
        },
      ]),
    )
    .catch(() => undefined);
}

export default function RootLayout() {
  const reduceMotion = useReducedMotion();
  const [loaded, error] = useFonts({
    BricolageGrotesque_800ExtraBold,
    Manrope_400Regular,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
    NotoSansDevanagari_400Regular,
    NotoSansDevanagari_600SemiBold,
    NotoSansDevanagari_700Bold,
  });
  // If a font fails, open with system fonts rather than stay on the splash forever.
  const ready = loaded || error !== null;

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => undefined);
  }, [ready]);

  if (!ready) return null;

  return (
    <GestureHandlerRootView style={styles.root}>
      <QueryClientProvider client={queryClient}>
        <BottomSheetModalProvider>
          {/* Paper screens need dark icons. Pine and ink screens set "light" themselves. */}
          <StatusBar style="dark" />
          <OfflineFrame>
            <BehindSheets>
              <Stack
                screenOptions={{
                  headerShown: false,
                  contentStyle: styles.screen,
                  // With Reduce Motion on, screens fade instead of sliding.
                  animation: reduceMotion ? 'fade' : 'ios_from_right',
                }}
              >
                {/* Its card grows out of the row that was tapped, so the screen only fades in. */}
                <Stack.Screen name="bus/[tripId]" options={{ animation: 'fade' }} />
              </Stack>
            </BehindSheets>
            <AlertCenter />
            <SharingCenter />
            <OnBusDialog />
            <OfflineCenter />
          </OfflineFrame>
        </BottomSheetModalProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  screen: { backgroundColor: colors.paper },
});
