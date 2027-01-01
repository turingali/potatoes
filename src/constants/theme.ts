import '@/global.css';

import { StyleSheet, type TextStyle, type ViewStyle } from 'react-native';

export const orchardSkies = {
  morning: { top: '#354593', glow: '#84609e', horizon: '#ffcf88' },
  day: { top: '#203999', glow: '#4166c9', horizon: '#a2dff4' },
  evening: { top: '#412d7a', glow: '#a54670', horizon: '#ff9966' },
  night: { top: '#17235a', glow: '#293e85', horizon: '#697ac1' },
};

/**
 * One blue, for the handwriting and what you can tap. Day: navy words on white cards, on a very
 * light blue page. Dark: white words on soft charcoal, with blue buttons. The four nutrients have
 * their own colours; other colours come from the drawings, and red words are only for errors.
 * Accent and text pass WCAG AA (4.5:1) on every surface in both.
 * Components read these with `useColors` or `themedStyles` from lib/theme.
 */
const day = {
  sunshine: '#ffdd75',
  onSunshine: '#1A2145',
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

  /** Deep blue behind the History calendar, and the words on it. */
  backdrop: '#1F3388',
  onBackdrop: '#FFFFFF',
  onBackdropQuiet: '#B9C4F0',

  /** A heart you've tapped, and its count. */
  like: '#D81B52',

  /** Dims the page behind a sheet or dialog. */
  scrim: 'rgba(20,24,48,0.45)',
  /** Behind a photo opened large, and over one that's busy. */
  photoScrim: 'rgba(12,14,24,0.78)',
  photoBusy: 'rgba(12,14,24,0.4)',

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
  sunshine: day.sunshine,
  onSunshine: day.onSunshine,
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

  backdrop: '#28315C',
  onBackdrop: '#FFFFFF',
  onBackdropQuiet: '#B4BEE6',

  like: '#FF6B94',

  scrim: 'rgba(0,0,0,0.6)',
  photoScrim: 'rgba(12,14,24,0.78)',
  photoBusy: 'rgba(12,14,24,0.4)',

  danger: '#F6A19A',
  dangerSoft: '#523236',

  protein: '#8FA2FF',
  carbs: '#F0A552',
  fat: '#A9CC62',
  fiber: '#5DB585',
};

export const palettes = { day, dark };
export type ThemeName = keyof typeof palettes;

/**
 * 4/8pt spacing scale. Things that belong together sit closer than things that don't:
 * xs inside a line of text and its caption, sm from a heading to what it names, md between rows
 * and between cards of one kind, lg for the page edge and inside cards, xl between sections.
 */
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
 * What a line means, everywhere:
 * hold, a faint line around something that only holds things (cards, dividers);
 * touch, a firm line around something you tap or type in; picked, the one you chose.
 * Dashed is an empty place waiting for something.
 */
export const border = {
  hold: StyleSheet.hairlineWidth,
  touch: 1,
  picked: 2,
} as const;

/** Heights. Things side by side share one. Compact ones add hitSlop to reach 48. */
export const size = {
  compact: 40,
  control: 48,
  /** A list row with one line of text, and one with two. */
  line: 52,
  row: 60,
} as const;

/** Icons: small beside text, medium in buttons, large on its own. */
export const iconSize = { sm: 16, md: 20, lg: 24 } as const;

/** Handwritten page titles in a bar beside a close or back button; the main tabs use `title`. */
export const BAR_TITLE = 30;

/** How see-through something is while pressed, and while it can't be used. */
export const faded = {
  pressed: 0.7,
  off: 0.45,
} as const;

/** The surface everything sits on: cards and grouped lists. */
export const card = (colors: Colors) =>
  ({
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: border.hold,
    borderColor: colors.border,
  }) satisfies ViewStyle;

/** A card pinned to the Tavern's board. */
export const note = (colors: Colors) =>
  ({
    ...card(colors),
    shadowColor: colors.shadow,
    shadowOpacity: 0.14,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  }) satisfies ViewStyle;

/**
 * IBM Plex Sans for words and numbers (its digits are all one width, so they line up), and a marker
 * pen for page titles.
 * Each weight is its own family — on Android, fontWeight doesn't select faces of a custom font.
 * Loaded in the root layout; keys must match `FONT_FILES`.
 */
export const fonts = {
  sans: 'PlexSans',
  sansSemiBold: 'PlexSans-SemiBold',
  /** Handwriting: titles, big numbers and short names. Too rough for body text. */
  hand: 'CoveredByYourGrace',
  /** The same handwriting, thinner, for the home screen widget. Only digits and month names; see scripts/make-light-hand.py. */
  handLight: 'CoveredByYourGrace-Light',
} as const;

export const FONT_FILES = {
  [fonts.sans]: require('@/assets/fonts/IBMPlexSans-Regular.ttf'),
  [fonts.sansSemiBold]: require('@/assets/fonts/IBMPlexSans-SemiBold.ttf'),
  [fonts.hand]: require('@/assets/fonts/CoveredByYourGrace.ttf'),
  [fonts.handLight]: require('@/assets/fonts/CoveredByYourGrace-Light.ttf'),
};

/**
 * Six text styles; keep the hierarchy to these. title names a page, heading a part of it, and row
 * each thing in a list. body is for sentences, label for buttons and fields, caption for details.
 */
export const typography = {
  title: { fontFamily: fonts.hand, fontSize: 40, lineHeight: 50 },
  heading: { fontFamily: fonts.sansSemiBold, fontSize: 18, lineHeight: 24, letterSpacing: -0.2 },
  row: { fontFamily: fonts.sansSemiBold, fontSize: 16, lineHeight: 22 },
  body: { fontFamily: fonts.sans, fontSize: 16, lineHeight: 22 },
  label: { fontFamily: fonts.sansSemiBold, fontSize: 14, lineHeight: 20 },
  caption: { fontFamily: fonts.sans, fontSize: 13, lineHeight: 18 },
} as const satisfies Record<string, TextStyle>;

export type TypographyVariant = keyof typeof typography;
