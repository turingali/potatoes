import { Platform } from 'react-native';

/** Sheets with a form long enough to scroll, where closing by accident loses real work. */
const TYPING_SHEETS = ['log-meal', 'saved-meal', 'supplement', 'post-dish', 'recipe-edit', 'write-recipe'];

/**
 * Android's own sheet closes on any downward swipe once its form is scrolled to the top, and
 * can't be told not to. There, SheetFrame draws these sheets itself on a see-through screen, so
 * only ✕ and the back button close them.
 */
export function isDrawnSheet(routeName: string) {
  return Platform.OS === 'android' && TYPING_SHEETS.includes(routeName);
}
