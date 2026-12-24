import '@/global.css';

import type { TextStyle } from 'react-native';

/**
 * Light-only "farmhouse" palette: parchment surfaces, wood ink, leaf-green actions and a
 * harvest-gold highlight, in the spirit of cozy farming games (original colours, no game art).
 * Accent and text pass WCAG AA (4.5:1) on every surface.
 */
export const colors = {
  background: '#F2E8D0',
  surface: '#FBF6E9',
  surfaceMuted: '#E9DDC1',
  border: '#D6C39C',

  text: '#3A2817',
  textSecondary: '#6B553C',
  textTertiary: '#8A7354',

  accent: '#36662B',
  accentPressed: '#2A5021',
  accentSoft: '#E1ECCF',
  onAccent: '#FFFDF6',

  danger: '#A8321F',
  dangerSoft: '#F6E0D6',

  /** Wooden frames, tabs and pixel ink. */
  wood: '#8A5A2E',
  woodDark: '#5A3A1D',
  woodLight: '#C08F5A',
  /** Highlights: stars, selected slots, progress. */
  gold: '#E3A932',

  protein: '#4F7CAC',
  carbs: '#D9A23B',
  fat: '#8E6BB0',
  fiber: '#5B8C5A',
} as const;

export type ColorName = keyof typeof colors;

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
 * Zed's fonts: IBM Plex Sans for text, Lilex (monospace) for numbers.
 * Each weight is its own family — on Android, fontWeight doesn't select faces of a custom font.
 * Loaded in the root layout; keys must match `FONT_FILES`.
 */
export const fonts = {
  sans: 'PlexSans',
  sansSemiBold: 'PlexSans-SemiBold',
  mono: 'Lilex',
  monoBold: 'Lilex-Bold',
  /** Pixel accents only (game bits, big numbers) — never body text. */
  pixel: 'Silkscreen',
  pixelBold: 'Silkscreen-Bold',
} as const;

export const FONT_FILES = {
  [fonts.sans]: require('@/assets/fonts/IBMPlexSans-Regular.ttf'),
  [fonts.sansSemiBold]: require('@/assets/fonts/IBMPlexSans-SemiBold.ttf'),
  [fonts.mono]: require('@/assets/fonts/Lilex-Regular.ttf'),
  [fonts.monoBold]: require('@/assets/fonts/Lilex-Bold.ttf'),
  [fonts.pixel]: require('@/assets/fonts/Silkscreen-Regular.ttf'),
  [fonts.pixelBold]: require('@/assets/fonts/Silkscreen-Bold.ttf'),
};

/** Five text styles — keep the hierarchy to these. Headings are slightly tightened. */
export const typography = {
  title: { fontFamily: fonts.sansSemiBold, fontSize: 28, lineHeight: 34, letterSpacing: -0.6 },
  heading: { fontFamily: fonts.sansSemiBold, fontSize: 18, lineHeight: 24, letterSpacing: -0.2 },
  body: { fontFamily: fonts.sans, fontSize: 16, lineHeight: 22 },
  label: { fontFamily: fonts.sansSemiBold, fontSize: 14, lineHeight: 20 },
  caption: { fontFamily: fonts.sans, fontSize: 13, lineHeight: 18 },
} as const satisfies Record<string, TextStyle>;

export type TypographyVariant = keyof typeof typography;

/** Monospace (Lilex) counterpart of a text style, for numbers. */
export function monoFamily(variant: TypographyVariant): string {
  return typography[variant].fontFamily === fonts.sansSemiBold ? fonts.monoBold : fonts.mono;
}
