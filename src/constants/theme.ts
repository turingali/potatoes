import '@/global.css';

import type { TextStyle } from 'react-native';

/**
 * Black and white. Day: white with black text and buttons. Dark: soft charcoal with off-white,
 * easier on the eyes than pure black. Colour is kept for food, nutrition, badges and warnings.
 * Accent and text pass WCAG AA (4.5:1) on every surface in both.
 * Components read these with `useColors` or `themedStyles` from lib/theme.
 */
const day = {
  background: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceMuted: '#F0F0F0',
  /** The selected segment, lifted off a muted track. */
  raised: '#FFFFFF',
  border: '#DCDCDC',
  shadow: '#000000',

  text: '#0A0A0A',
  textSecondary: '#525252',
  textTertiary: '#6B6B6B',

  accent: '#0A0A0A',
  accentPressed: '#333333',
  accentSoft: '#EDEDED',
  /** Text on accent, danger or text-coloured fills. */
  onAccent: '#FFFFFF',
  /** Text on photos and cook badges, which look the same in both themes. */
  onPhoto: '#FFFFFF',

  danger: '#C62828',
  dangerPressed: '#9B1C1C',
  dangerSoft: '#FDE8E8',

  /** Pixel frames and the first food in a meal's colour bar. */
  ink: '#0A0A0A',
  /** Highlights: stars, selected slots, progress. */
  gold: '#E3A932',

  protein: '#4F7CAC',
  carbs: '#D9A23B',
  fat: '#8E6BB0',
  fiber: '#5B8C5A',
};

export type Colors = typeof day;
export type ColorName = keyof Colors;

const dark: Colors = {
  background: '#141414',
  surface: '#1E1E1E',
  surfaceMuted: '#2B2B2B',
  raised: '#454545',
  border: '#3A3A3A',
  shadow: '#000000',

  text: '#EAEAEA',
  textSecondary: '#B4B4B4',
  textTertiary: '#9A9A9A',

  accent: '#E4E4E4',
  accentPressed: '#C9C9C9',
  accentSoft: '#333333',
  onAccent: '#141414',
  onPhoto: '#FFFFFF',

  danger: '#F28B82',
  dangerPressed: '#F6AEA8',
  dangerSoft: '#3D2220',

  ink: '#EAEAEA',
  gold: '#E3A932',

  protein: '#7FA8D4',
  carbs: '#E0B04F',
  fat: '#B394D3',
  fiber: '#86B584',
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
