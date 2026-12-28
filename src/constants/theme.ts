import '@/global.css';

import type { TextStyle } from 'react-native';

function palette(
  background: string, text: string, surface: string, surfaceMuted: string,
  secondary: string, accentSoft: string, accentFill = text, onAccent = background,
) {
  return {
    background, text, surface, surfaceMuted, raised: surface, border: accentSoft, shadow: text,
    textSecondary: secondary, textTertiary: secondary,
    accent: text, accentPressed: text, accentSoft, accentFill, accentFillPressed: accentFill,
    onAccent, onPhoto: '#FFFFFF',
    danger: '#901037', dangerSoft: '#FFD7DE',
    protein: text, carbs: secondary, fat: '#DE6F32', fiber: '#67932C',
  };
}

const day = palette('#FFD7DE', '#5A0A22', '#FFE9ED', '#FFC3CF', '#80263F', '#FF9FB4', '#6D0F2B');
const dark = {
  ...palette('#282228', '#FFE1E7', '#382D36', '#483641', '#EEC1CD', '#653948', '#FF9FB4', '#410E20'),
  danger: '#FFA9B6', dangerSoft: '#572B3A', fat: '#FFA45C', fiber: '#C3DF51',
};

export const palettes = { day, dark };
export type ThemeName = keyof typeof palettes;
export type Colors = typeof day;
export type ColorName = keyof Colors;

function night(background: string, text: string, surface: string, muted: string, fill: string) {
  return {
    ...palette(background, text, surface, muted, text, muted, fill, background),
    danger: dark.danger, dangerSoft: dark.dangerSoft, fat: dark.fat, fiber: dark.fiber,
  };
}

export const screenPalettes = {
  today: palettes,
  log: {
    day: palette('#FFC928', '#402200', '#FFF3CF', '#FFE28A', '#674000', '#F1A913'),
    dark: night('#302316', '#FFF0C1', '#44321F', '#624627', '#FFC928'),
  },
  tavern: {
    day: {
      ...palette('#0C5131', '#EAF7BB', '#14603B', '#1C7046', '#EAF7BB', '#20784C', '#FF8F2B', '#3A1500'),
      danger: '#FFE5D6', dangerSoft: '#82332E',
    },
    dark: night('#10291F', '#EAF7BB', '#16402E', '#22593E', '#FF9E49'),
  },
  saved: {
    day: palette('#FFE9A8', '#23235C', '#FFF4CF', '#FFDB78', '#48416C', '#FFC64F'),
    dark: night('#222139', '#FFE9A8', '#312F50', '#47446F', '#FFE9A8'),
  },
  recipe: {
    day: palette('#FF5A36', '#3B0700', '#FFD6C4', '#FFAF92', '#491004', '#FF9377', '#0F4A2A', '#C8F0A0'),
    dark: night('#351E1B', '#FFE2D6', '#492C25', '#6B392D', '#C8F0A0'),
  },
  history: {
    day: palette('#FFE3A1', '#2B1A4A', '#FFF2CD', '#FFDA7C', '#4D375F', '#FFC255'),
    dark: night('#251D35', '#FFF0CA', '#392C50', '#4C3966', '#FFE3A1'),
  },
};

export type ScreenPalette = keyof typeof screenPalettes;

/** 4/8pt spacing scale. */
export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
} as const;

export const fonts = {
  sans: 'RoundedMedium',
  sansSemiBold: 'RoundedBold',
  mono: 'RoundedBold',
  monoBold: 'RoundedBlack',
  hand: 'RoundedBlack',
} as const;

export const FONT_FILES = {
  RoundedMedium: require('@/assets/fonts/RoundedMedium.ttf'),
  RoundedBold: require('@/assets/fonts/RoundedBold.ttf'),
  RoundedBlack: require('@/assets/fonts/RoundedBlack.ttf'),
};

/** Five text styles — keep the hierarchy to these. */
export const typography = {
  title: { fontFamily: fonts.hand, fontSize: 34, lineHeight: 44, letterSpacing: -1.2 },
  heading: { fontFamily: fonts.sansSemiBold, fontSize: 18, lineHeight: 24, letterSpacing: -0.2 },
  body: { fontFamily: fonts.sans, fontSize: 16, lineHeight: 22 },
  label: { fontFamily: fonts.sansSemiBold, fontSize: 14, lineHeight: 20 },
  caption: { fontFamily: fonts.sans, fontSize: 13, lineHeight: 18 },
} as const satisfies Record<string, TextStyle>;

export type TypographyVariant = keyof typeof typography;

export function monoFamily(variant: TypographyVariant): string {
  if (variant === 'title') return fonts.hand;
  return typography[variant].fontFamily === fonts.sansSemiBold ? fonts.monoBold : fonts.mono;
}
