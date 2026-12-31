import { Platform } from 'react-native';

/** Sheets with a form long enough to scroll, where closing by accident loses real work. */
const TYPING_SHEETS = ['supplement', 'post-dish', 'recipe-edit'];

/** Sheets only as tall as what's in them, so the page behind stays in view. */
const SHORT_SHEETS = ['share-recipe', 'share-dish', 'share-wall'];

export function isShortSheet(routeName: string) {
  return SHORT_SHEETS.includes(routeName);
}

/**
 * Android's own sheet closes on any downward swipe once its form is scrolled to the top, and
 * can't be told not to. There, SheetFrame draws these sheets itself on a see-through screen, so
 * only ✕ and the back button close them.
 */
export function isDrawnSheet(routeName: string) {
  return routeName === 'log-meal' || routeName === 'write-recipe' || (Platform.OS === 'android' && TYPING_SHEETS.includes(routeName));
}
