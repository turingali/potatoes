/** potatoes://expo-sharing, the URL expo-sharing opens the app with. */
const SHARE_URL = /^[a-z][\w+.-]*:\/\/expo-sharing(?:[/?#]|$)/i;

/**
 * Links that open the app go through here first. A share from another app arrives as an
 * expo-sharing URL, which isn't a screen: start on Today (or stay where the app is) and let
 * useRecipeShares open the import sheet with the shared text.
 */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): string | null {
  if (SHARE_URL.test(path)) return initial ? '/' : null;
  return path;
}
