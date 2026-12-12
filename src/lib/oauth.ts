import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';

import { finishOAuth } from '@/api/generated/endpoints';
import type { OAuthFinishOutputBody, OAuthStartOutputBody } from '@/api/generated/model';

/** Sign-in providers that run in a browser tab (Google uses the native picker instead). */
export type BrowserProvider = 'strava' | 'chesscom';

export const PROVIDER_LABELS: Record<BrowserProvider | 'google', string> = {
  google: 'Google',
  strava: 'Strava',
  chesscom: 'Chess.com',
};

/** The deep link the server sends the browser back to. Handled by src/app/oauth-return.tsx. */
const RETURN_PATH = 'oauth-return';

/**
 * Runs one browser sign-in: the server starts it, the provider's page opens in a browser tab,
 * and the ticket it returns plus our flow secret are traded for the result.
 * Resolves null if the person closed the tab or said no.
 */
export async function runBrowserAuth(
  start: (returnUrl: string) => Promise<OAuthStartOutputBody>,
): Promise<OAuthFinishOutputBody | null> {
  const returnUrl = Linking.createURL(RETURN_PATH);
  const { authorizeUrl, flowSecret } = await start(returnUrl);
  const result = await WebBrowser.openAuthSessionAsync(authorizeUrl, returnUrl);
  if (result.type !== 'success') return null;

  const params = Linking.parse(result.url).queryParams ?? {};
  const { error, ticket } = params;
  if (error === 'cancelled') return null;
  if (typeof error === 'string') throw new Error(error);
  if (typeof ticket !== 'string') throw new Error('Sign-in didn’t finish. Try again.');
  return finishOAuth({ ticket, flowSecret });
}
