import { QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { colors, FONT_FILES, fonts, radius } from '@/constants/theme';
import { queryClient } from '@/lib/query-client';

// Keep the splash up until the Zed fonts are ready, so text never flashes in the system font.
void SplashScreen.preventAutoHideAsync();

export const unstable_settings = {
  // Opening /log-meal directly still has the tabs underneath.
  anchor: '(tabs)',
};

const sheetOptions = {
  presentation: 'formSheet',
  headerShown: false,
  sheetAllowedDetents: [1] as number[],
  sheetGrabberVisible: true,
  sheetCornerRadius: radius.xl,
  contentStyle: { backgroundColor: colors.background },
} as const;

const navTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: colors.accent,
    background: colors.background,
    card: colors.surface,
    text: colors.text,
    border: colors.border,
  },
  fonts: {
    regular: { fontFamily: fonts.sans, fontWeight: '400' },
    medium: { fontFamily: fonts.sans, fontWeight: '400' },
    bold: { fontFamily: fonts.sansSemiBold, fontWeight: '400' },
    heavy: { fontFamily: fonts.sansSemiBold, fontWeight: '400' },
  },
} satisfies typeof DefaultTheme;

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(FONT_FILES);
  const ready = fontsLoaded || !!fontError; // On error, fall back to the system font rather than hang.

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider value={navTheme}>
        <StatusBar style="dark" />
        <Stack screenOptions={{ contentStyle: { backgroundColor: colors.background } }}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="log-meal" options={sheetOptions} />
          <Stack.Screen name="saved-meal" options={sheetOptions} />
          <Stack.Screen name="supplement" options={sheetOptions} />
        </Stack>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
