import '@/global.css';

import type { TextStyle } from 'react-native';

/**
 * One blue. Day: blue ink on white paper. Dark: white ink on deep navy. Everything is a shade of
 * that blue, the four nutrients too; red is only for error messages.
 * Accent and text pass WCAG AA (4.5:1) on every surface in both.
 * Components read these with `useColors` or `themedStyles` from lib/theme.
 */
const day = {
  background: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceMuted: '#EEF1FB',
  /** The selected segment, lifted off a muted track. */
  raised: '#FFFFFF',
  border: '#B4C0EA',
  shadow: '#2A42AA',

  text: '#2A42AA',
  textSecondary: '#4A5FBC',
  textTertiary: '#5266BC',

  accent: '#2A42AA',
  accentPressed: '#1F3388',
  accentSoft: '#E3E8FA',
  /** Text on accent, or on text-coloured fills. */
  onAccent: '#FFFFFF',
  /** Text on photos and cook badges, which look the same in both themes. */
  onPhoto: '#FFFFFF',

  danger: '#C62828',
  dangerSoft: '#FDE8E8',

  protein: '#2A42AA',
  carbs: '#6C82DC',
  fat: '#9BABEC',
  fiber: '#1B2A6E',
};

export type Colors = typeof day;
export type ColorName = keyof Colors;

const dark: Colors = {
  background: '#101A42',
  surface: '#18245A',
  surfaceMuted: '#24316C',
  raised: '#3A4A94',
  border: '#3B4B93',
  shadow: '#000000',

  text: '#EEF1FF',
  textSecondary: '#BAC4EE',
  textTertiary: '#A3AFE2',

  accent: '#EEF1FF',
  accentPressed: '#CDD5F8',
  accentSoft: '#2E3D82',
  onAccent: '#1F3388',
  onPhoto: '#FFFFFF',

  danger: '#F6A19A',
  dangerSoft: '#4A2440',

  protein: '#EEF1FF',
  carbs: '#A9B7F2',
  fat: '#7C90E8',
  fiber: '#5468C8',
};

export const palettes = { day, dark };
export type ThemeName = keyof typeof palettes;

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

/**
 * IBM Plex Sans for text, Lilex (monospace) for numbers, and a marker pen for titles.
 * Each weight is its own family — on Android, fontWeight doesn't select faces of a custom font.
 * Loaded in the root layout; keys must match `FONT_FILES`.
 */
export const fonts = {
  sans: 'PlexSans',
  sansSemiBold: 'PlexSans-SemiBold',
  mono: 'Lilex',
  monoBold: 'Lilex-Bold',
  /** Handwriting: titles, big numbers and short names. Too rough for body text. */
  hand: 'CoveredByYourGrace',
} as const;

export const FONT_FILES = {
  [fonts.sans]: require('@/assets/fonts/IBMPlexSans-Regular.ttf'),
  [fonts.sansSemiBold]: require('@/assets/fonts/IBMPlexSans-SemiBold.ttf'),
  [fonts.mono]: require('@/assets/fonts/Lilex-Regular.ttf'),
  [fonts.monoBold]: require('@/assets/fonts/Lilex-Bold.ttf'),
  [fonts.hand]: require('@/assets/fonts/CoveredByYourGrace.ttf'),
};

/** Five text styles — keep the hierarchy to these. */
export const typography = {
  title: { fontFamily: fonts.hand, fontSize: 40, lineHeight: 50 },
  heading: { fontFamily: fonts.sansSemiBold, fontSize: 18, lineHeight: 24, letterSpacing: -0.2 },
  body: { fontFamily: fonts.sans, fontSize: 16, lineHeight: 22 },
  label: { fontFamily: fonts.sansSemiBold, fontSize: 14, lineHeight: 20 },
  caption: { fontFamily: fonts.sans, fontSize: 13, lineHeight: 18 },
} as const satisfies Record<string, TextStyle>;

export type TypographyVariant = keyof typeof typography;

/** Monospace (Lilex) counterpart of a text style, for numbers. Titles stay handwritten. */
export function monoFamily(variant: TypographyVariant): string {
  if (variant === 'title') return fonts.hand;
  return typography[variant].fontFamily === fonts.sansSemiBold ? fonts.monoBold : fonts.mono;
}
