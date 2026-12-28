import * as SecureStore from 'expo-secure-store';
import * as SystemUI from 'expo-system-ui';
import { createContext, use, useSyncExternalStore } from 'react';
import { StyleSheet, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';

import { palettes, screenPalettes, type Colors, type ScreenPalette, type ThemeName } from '@/constants/theme';

const KEY = 'potatoes.theme';

function readSaved(): ThemeName {
  try {
    return SecureStore.getItem(KEY) === 'dark' ? 'dark' : 'day';
  } catch {
    return 'day';
  }
}

// Read before the first screen draws, so the app never flashes the other theme.
let chosen = readSaved();
const listeners = new Set<() => void>();

/** Shows behind screens while they slide in. */
function paintWindow() {
  SystemUI.setBackgroundColorAsync(palettes[chosen].background).catch(() => {});
}
paintWindow();

/** Switches the whole app, and remembers the choice on this phone. */
export function chooseTheme(theme: ThemeName) {
  chosen = theme;
  listeners.forEach((l) => l());
  paintWindow();
  // If it can't be saved, the theme just goes back to the old one next time.
  SecureStore.setItemAsync(KEY, theme).catch(() => {});
}

export function useChosenTheme(): ThemeName {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => chosen,
    () => 'day',
  );
}

/** The theme for everything inside. The root sets the chosen one; wrap a part in it to fix its look. */
export const ThemeContext = createContext<ThemeName>('day');
export const ScreenContext = createContext<ScreenPalette>('today');

export function useColors(): Colors {
  return screenPalettes[use(ScreenContext)][use(ThemeContext)];
}

/**
 * StyleSheet.create for styles that use colours. Returns a hook:
 *
 *   const useStyles = themedStyles((colors) => ({ card: { backgroundColor: colors.surface } }));
 */
export function themedStyles<T extends Record<string, ViewStyle | TextStyle | ImageStyle>>(styles: (colors: Colors) => T) {
  const sheets = new Map<Colors, T>();
  return function useStyles() {
    const colors = useColors();
    let sheet = sheets.get(colors);
    if (!sheet) {
      sheet = StyleSheet.create(styles(colors));
      sheets.set(colors, sheet);
    }
    return sheet;
  };
}
