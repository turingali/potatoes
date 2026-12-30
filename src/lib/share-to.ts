import { requireOptionalNativeModule } from 'expo';

/** Missing on iPhone, on the web, and in installs from before it. */
const ShareTo = requireOptionalNativeModule<{ send(app: string, screen: string, picture: string): Promise<boolean> }>('ShareTo');

/** Where a picture can go in one tap. `screen` is part of the name of the app's own screen for it. */
export const SHARE_PLACES = {
  story: { label: 'Instagram story', app: 'Instagram', id: 'com.instagram.android', screen: 'Story' },
  x: { label: 'X post', app: 'X', id: 'com.twitter.android', screen: 'Composer' },
} as const;

export type SharePlace = keyof typeof SHARE_PLACES;

export const canShareTo = ShareTo !== null;

/** Opens the app with the picture ready to post. False if the app isn't on this phone. */
export async function shareTo(place: SharePlace, picture: string): Promise<boolean> {
  const { id, screen } = SHARE_PLACES[place];
  return ShareTo ? ShareTo.send(id, screen, picture) : false;
}
