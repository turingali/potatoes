import { PermissionsAndroid, Platform, type Permission } from 'react-native';

/** "some" is Android 14's choice to show the app only the photos you pick. */
export type GalleryAccess = 'all' | 'some' | 'none' | 'blocked';

const version = Platform.OS === 'android' ? Platform.Version : 0;
const ALL: Permission = version >= 33 ? 'android.permission.READ_MEDIA_IMAGES' : 'android.permission.READ_EXTERNAL_STORAGE';
const SOME: Permission | null = version >= 34 ? 'android.permission.READ_MEDIA_VISUAL_USER_SELECTED' : null;

export async function galleryAccess(): Promise<GalleryAccess> {
  if (await PermissionsAndroid.check(ALL)) return 'all';
  return SOME && (await PermissionsAndroid.check(SOME)) ? 'some' : 'none';
}

/** Nobody answers this fast: the phone said no without asking. */
const TOO_FAST_MS = 500;

/** Asks for the gallery. Asking again after "some" lets the person pick more. "blocked" means only the phone's settings can allow it now. */
export async function askForGallery(): Promise<GalleryAccess> {
  const askedAt = Date.now();
  const answers = await PermissionsAndroid.requestMultiple(SOME ? [ALL, SOME] : [ALL]);
  const answeredIn = Date.now() - askedAt;
  const access = await galleryAccess();
  if (access !== 'none') return access;
  // Closing the question without answering also comes back as never_ask_again.
  return answers[ALL] === 'never_ask_again' && answeredIn < TOO_FAST_MS ? 'blocked' : 'none';
}
