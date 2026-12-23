/** potatoes://expo-sharing, the URL expo-sharing opens the app with. */
const SHARE_URL = /^[a-z][\w+.-]*:\/\/expo-sharing(?:[/?#]|$)/i;

/**
 * Links that open the app go through here first. Something shared into potatoes from another
 * app (an Instagram reel link) arrives as an expo-sharing URL; send it to the import sheet,
 * which reads the shared text itself.
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  return SHARE_URL.test(path) ? '/import-recipe?shared=1' : path;
}
