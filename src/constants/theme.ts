import '@/global.css';

import type { TextStyle } from 'react-native';

/**
 * One blue, for the handwriting and what you can tap. Day: navy words on white cards, on a very
 * light blue page. Dark: white words on soft charcoal, with blue buttons. The four nutrients have
 * their own colours; other colours come from the drawings, and red words are only for errors.
 * Accent and text pass WCAG AA (4.5:1) on every surface in both.
 * Components read these with `useColors` or `themedStyles` from lib/theme.
 */
const day = {
  background: '#F4F6FD',
  surface: '#FFFFFF',
  surfaceMuted: '#E9EDFA',
  /** The selected segment, lifted off a muted track. */
  raised: '#FFFFFF',
  border: '#C9D2F0',
  shadow: '#2A42AA',

  text: '#1A2145',
  textSecondary: '#505A80',
  textTertiary: '#5B6488',

  /** Handwriting, hand-drawn outlines, and the icons and quiet buttons you tap. */
  ink: '#2A42AA',

  /** Blue words, icons and outlines. */
  accent: '#2A42AA',
  /** Blue words on accentSoft. */
  accentPressed: '#1F3388',
  accentSoft: '#E3E8FA',
  /** Solid blue: buttons, the selected day, filled bars. */
  accentFill: '#2A42AA',
  accentFillPressed: '#1F3388',
  /** Text on accentFill. */
  onAccent: '#FFFFFF',
  /** Text on photos and cook badges, which look the same in both themes. */
  onPhoto: '#FFFFFF',

  /** The yellow paper note on the board, the same in both themes, and the words on it. */
  note: '#F5C93A',
  onNote: '#3A2606',

  danger: '#C62828',
  dangerSoft: '#FDE8E8',

  /** Each nutrient is the colour of its picture, or blue for protein. For bars and dots, not words. */
  protein: '#3F5BD9',
  carbs: '#D07A22',
  fat: '#749C34',
  fiber: '#2F7D4F',
};

export type Colors = typeof day;
export type ColorName = keyof Colors;

const dark: Colors = {
  background: '#222429',
  surface: '#2B2E34',
  surfaceMuted: '#373A42',
  raised: '#424651',
  border: '#4A4E59',
  shadow: '#000000',

  text: '#F4F5F8',
  textSecondary: '#C8CBD4',
  textTertiary: '#B0B4BF',

  ink: '#F4F5F8',

  accent: '#B4C0FF',
  accentPressed: '#CBD3FF',
  accentSoft: '#37416F',
  accentFill: '#4560E0',
  accentFillPressed: '#3850C6',
  onAccent: '#FFFFFF',
  onPhoto: '#FFFFFF',

  note: '#F5C93A',
  onNote: '#3A2606',

  danger: '#F6A19A',
  dangerSoft: '#523236',

  protein: '#8FA2FF',
  carbs: '#F0A552',
  fat: '#A9CC62',
  fiber: '#5DB585',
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
  /** The same handwriting, thinner, for the home screen widget. Only digits and month names; see scripts/make-light-hand.py. */
  handLight: 'CoveredByYourGrace-Light',
} as const;

export const FONT_FILES = {
  [fonts.sans]: require('@/assets/fonts/IBMPlexSans-Regular.ttf'),
  [fonts.sansSemiBold]: require('@/assets/fonts/IBMPlexSans-SemiBold.ttf'),
  [fonts.mono]: require('@/assets/fonts/Lilex-Regular.ttf'),
  [fonts.monoBold]: require('@/assets/fonts/Lilex-Bold.ttf'),
  [fonts.hand]: require('@/assets/fonts/CoveredByYourGrace.ttf'),
  [fonts.handLight]: require('@/assets/fonts/CoveredByYourGrace-Light.ttf'),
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
