import { requireOptionalNativeModule } from 'expo';

/** Missing on iPhone, on the web, and in installs from before it. */
const ShareTo = requireOptionalNativeModule<{ send(app: string, picture: string): Promise<boolean> }>('ShareTo');

const APPS = {
  instagram: { name: 'Instagram', id: 'com.instagram.android' },
  x: { name: 'X (Twitter)', id: 'com.twitter.android' },
} as const;

export type SocialApp = keyof typeof APPS;

export const SOCIAL_APPS = Object.entries(APPS).map(([key, { name }]) => ({ key: key as SocialApp, name }));

export const canShareTo = ShareTo !== null;

/** Opens the app with the picture ready to post. False if the app isn't on this phone. */
export async function shareTo(app: SocialApp, picture: string): Promise<boolean> {
  return ShareTo ? ShareTo.send(APPS[app].id, picture) : false;
}
