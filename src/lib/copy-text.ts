import { requireOptionalNativeModule } from 'expo';

/** Copies it, or returns false on an install from before the app could. */
export async function copyText(text: string) {
  if (!requireOptionalNativeModule('ExpoClipboard')) return false;
  const { setStringAsync } = await import('expo-clipboard');
  return setStringAsync(text);
}
