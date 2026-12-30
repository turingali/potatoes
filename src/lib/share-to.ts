import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

/** Missing on iPhone, on the web, and in installs from before it. */
const ShareTo = requireOptionalNativeModule<{
  sendTo?(app: string, screen: string, picture: string): Promise<boolean>;
  /** Not in installs before 0.1.49. */
  saveToGallery?(picture: string): Promise<boolean>;
}>('ShareTo');

/** Where a picture can go in one tap. `screen` is part of the name of the app's own screen for it. */
export const SHARE_PLACES = {
  whatsapp: { label: 'Send on WhatsApp', app: 'WhatsApp', id: 'com.whatsapp', screen: 'ContactPicker' },
  story: { label: 'Instagram story', app: 'Instagram', id: 'com.instagram.android', screen: 'Story' },
  x: { label: 'X post', app: 'X', id: 'com.twitter.android', screen: 'Composer' },
} as const;

export type SharePlace = keyof typeof SHARE_PLACES;

/** The ones that put it where everyone can see. */
export const POST_PLACES = ['story', 'x'] as const satisfies SharePlace[];

/** 0.1.40 had an older way, which this doesn't use. */
export const canShareTo = !!ShareTo?.sendTo;

/** Opens the app with the picture ready to post. False if the app isn't on this phone. */
export async function shareTo(place: SharePlace, picture: string): Promise<boolean> {
  const { id, screen } = SHARE_PLACES[place];
  return ShareTo?.sendTo ? ShareTo.sendTo(id, screen, picture) : false;
}

/** Before Android 10, saving would need the person's permission. */
export const canSaveToGallery = !!ShareTo?.saveToGallery && Number(Platform.Version) >= 29;

/** Puts a JPEG in the phone's gallery. */
export async function saveToGallery(picture: string) {
  if (!(await ShareTo?.saveToGallery?.(picture))) throw new Error('This phone can’t save pictures.');
}
