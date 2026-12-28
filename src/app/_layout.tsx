import { QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { DefaultTheme, Stack, ThemeProvider, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { use, useEffect } from 'react';
import { Platform } from 'react-native';

import { routePalette } from '@/components/screen-theme';
import { DialogHost } from '@/components/dialog';
import { FONT_FILES, fonts, radius, screenPalettes } from '@/constants/theme';
import { useAnalytics } from '@/lib/analytics';
import { queryClient } from '@/lib/query-client';
import { SessionProvider, useSession } from '@/lib/session';
import { ThemeContext, useChosenTheme, useColors } from '@/lib/theme';
import { isDrawnSheet } from '@/lib/typing-sheets';
import { useWelcomed } from '@/lib/welcome';

// Keep the splash up until the fonts and the saved session are ready, so the app never
// flashes the system font or the sign-in screen for someone who's already signed in.
void SplashScreen.preventAutoHideAsync();

// A share from Instagram opens the import sheet straight away; keep the tabs underneath it.
export const unstable_settings = { anchor: '(tabs)' };

const sheetOptions = {
  presentation: 'formSheet',
  headerShown: false,
  sheetAllowedDetents: [1] as number[],
  sheetGrabberVisible: true,
  sheetCornerRadius: radius.xl,
} as const;

const drawnSheetOptions = {
  presentation: 'transparentModal',
  animation: 'slide_from_bottom',
  headerShown: false,
  contentStyle: { backgroundColor: 'transparent' },
} as const;

const typingSheetOptions = ({ route }: { route: { name: string } }) =>
  isDrawnSheet(route.name) ? drawnSheetOptions : sheetOptions;

// Android lays a sheet out at its tallest height, so a second, taller stop would push the
// footer buttons off screen until the sheet is dragged up.
const importSheetOptions = {
  ...sheetOptions,
  sheetAllowedDetents: Platform.OS === 'android' ? [0.62] : [0.62, 1],
};

const navFonts = {
  regular: { fontFamily: fonts.sans, fontWeight: '400' },
  medium: { fontFamily: fonts.sans, fontWeight: '400' },
  bold: { fontFamily: fonts.sansSemiBold, fontWeight: '400' },
  heavy: { fontFamily: fonts.sansSemiBold, fontWeight: '400' },
} as const;

export default function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <SessionProvider>
        <ThemeContext value={useChosenTheme()}>
          <ThemedApp />
        </ThemeContext>
      </SessionProvider>
    </QueryClientProvider>
  );
}

/** Colours the parts we don't draw ourselves: screen headers, transitions and the status bar. */
function ThemedApp() {
  const dark = use(ThemeContext) === 'dark';
  const path = usePathname();
  const lightStatus = dark || path === '/tavern' || path.startsWith('/cook/') || path === '/welcome';
  const colors = useColors();
  const navTheme = {
    dark,
    colors: {
      ...DefaultTheme.colors,
      primary: colors.accent,
      background: colors.background,
      card: colors.surface,
      text: colors.text,
      border: colors.border,
    },
    fonts: navFonts,
  };
  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style={lightStatus ? 'light' : 'dark'} />
      <RootNavigator />
      <DialogHost />
    </ThemeProvider>
  );
}

/** Signed out: the welcome stories once, then sign-in. Signed in: the app. */
function RootNavigator() {
  const theme = use(ThemeContext);
  const [fontsLoaded, fontError] = useFonts(FONT_FILES);
  const fontsReady = fontsLoaded || !!fontError; // On error, fall back to the system font rather than hang.
  const { state } = useSession();
  useAnalytics();
  const welcomed = useWelcomed();
  const ready = fontsReady && state.status !== 'loading' && welcomed !== undefined;
  const signedIn = state.status === 'signedIn';

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  return (
    <Stack screenOptions={({ route }) => {
      const colors = screenPalettes[routePalette(route.name)][theme];
      return {
        contentStyle: { backgroundColor: colors.background },
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.text,
        headerShadowVisible: false,
      };
    }}>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="log-meal" options={typingSheetOptions} />
        <Stack.Screen name="saved-meal" options={typingSheetOptions} />
        <Stack.Screen name="supplements" options={{ title: 'Supplements', headerBackTitle: 'Back' }} />
        <Stack.Screen name="supplement" options={typingSheetOptions} />
        <Stack.Screen name="post-dish" options={typingSheetOptions} />
        <Stack.Screen name="account" options={sheetOptions} />
        <Stack.Screen name="cook-name" options={sheetOptions} />
        <Stack.Screen name="cook/[username]" options={{ headerBackTitle: 'Back' }} />
        <Stack.Screen name="import-recipe" options={importSheetOptions} />
        <Stack.Screen name="recipe-edit" options={typingSheetOptions} />
        <Stack.Screen name="recipe/[id]" options={{ headerBackTitle: 'Back' }} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn && !welcomed}>
        <Stack.Screen name="welcome" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn && !!welcomed}>
        <Stack.Screen name="sign-in" options={{ headerShown: false }} />
      </Stack.Protected>
      {/* Browser sign-in lands here and it closes itself; signed in or not. */}
      <Stack.Screen
        name="oauth-return"
        options={{ headerShown: false, presentation: 'transparentModal', animation: 'none' }}
      />
    </Stack>
  );
}
