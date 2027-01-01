import { isRunningInExpoGo } from 'expo';
import * as SecureStore from 'expo-secure-store';
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { setOnSessionExpired, setSessionToken } from '@/api/client';
import {
  getListIdentitiesQueryKey,
  getMe,
  signInDev,
  startConnectIdentity,
  startOAuthSignIn,
  signInWithGoogle as exchangeGoogleToken,
  signOut as endServerSession,
} from '@/api/generated/endpoints';
import type { User } from '@/api/generated/model';
import { forgetJustLogged } from '@/lib/log-again';
import { runBrowserAuth, type BrowserProvider } from '@/lib/oauth';
import { queryClient } from '@/lib/query-client';
import { forgetRemovedMeals } from '@/lib/removed-meals';
import { deleteSavedMealPhotos } from '@/lib/saved-meal-photos';
import { forgetDish } from '@/lib/share-dish';

const TOKEN_KEY = 'potatoes.session';
const USER_KEY = 'potatoes.user';

/** Expo Go can't load Google Sign-In's native module — it's only in our own builds. */
export const GOOGLE_SIGN_IN_AVAILABLE = !isRunningInExpoGo();

const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;

type SessionState =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'signedIn'; user: User };

type SessionContextValue = {
  state: SessionState;
  /** Resolves false if the person closed the Google picker. Throws a readable Error on failure. */
  signInWithGoogle: () => Promise<boolean>;
  /** Strava / Chess.com in a browser tab. Resolves false if the person backed out. */
  signInWithProvider: (provider: BrowserProvider) => Promise<boolean>;
  /** Adds Strava / Chess.com as a way to sign in to the current account. */
  connectProvider: (provider: BrowserProvider) => Promise<boolean>;
  /** After the server changed the user (e.g. a new cook name). */
  setUser: (user: User) => Promise<void>;
  /** Local development only (server needs DEV_AUTH=1). */
  signInWithEmail: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const SessionContext = createContext<SessionContextValue | null>(null);

export function useSession() {
  const value = use(SessionContext);
  if (!value) throw new Error('useSession must be used inside <SessionProvider>');
  return value;
}

/** Loads the saved session on start, and handles sign-in and sign-out. */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ status: 'loading' });

  const clearLocal = useCallback(async () => {
    forgetDish();
    setSessionToken(null);
    await Promise.all([SecureStore.deleteItemAsync(TOKEN_KEY), SecureStore.deleteItemAsync(USER_KEY)]);
    queryClient.clear(); // never show one person's cached data to the next
    forgetJustLogged();
    setState({ status: 'signedOut' });
  }, []);

  const save = useCallback(async (token: string, user: User) => {
    forgetDish();
    setSessionToken(token);
    await SecureStore.setItemAsync(TOKEN_KEY, token);
    await SecureStore.setItemAsync(USER_KEY, JSON.stringify(user));
    queryClient.clear();
    setState({ status: 'signedIn', user });
  }, []);

  // Restore the saved session; the cached user shows instantly while /me refreshes it.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [token, userJson] = await Promise.all([
        SecureStore.getItemAsync(TOKEN_KEY),
        SecureStore.getItemAsync(USER_KEY),
      ]);
      if (cancelled) return;
      if (!token || !userJson) {
        setState({ status: 'signedOut' });
        return;
      }
      setSessionToken(token);
      setState({ status: 'signedIn', user: JSON.parse(userJson) as User });
      try {
        const fresh = await getMe();
        if (!cancelled) {
          await SecureStore.setItemAsync(USER_KEY, JSON.stringify(fresh));
          setState({ status: 'signedIn', user: fresh });
        }
      } catch {
        // Offline is fine — keep the cached user. A 401 signs out via the handler below.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // The server rejected our session: drop it and show sign-in.
  useEffect(() => {
    setOnSessionExpired(() => void clearLocal());
    return () => setOnSessionExpired(null);
  }, [clearLocal]);

  const signInWithGoogle = useCallback(async () => {
    if (!GOOGLE_SIGN_IN_AVAILABLE) throw new Error('Google sign-in isn’t available in Expo Go.');
    if (!GOOGLE_WEB_CLIENT_ID) throw new Error('Google sign-in isn’t set up in this build.');
    // Loaded on demand so Expo Go (which lacks the native module) never imports it.
    const { GoogleSignin, isErrorWithCode, isSuccessResponse, statusCodes } = await import(
      '@react-native-google-signin/google-signin'
    );
    GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID });
    try {
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      const response = await GoogleSignin.signIn();
      if (!isSuccessResponse(response)) return false;
      const idToken = response.data.idToken;
      if (!idToken) throw new Error('Google didn’t return an ID token.');
      const { token, user } = await exchangeGoogleToken({ idToken });
      await save(token, user);
      return true;
    } catch (e) {
      if (isErrorWithCode(e)) {
        if (e.code === statusCodes.IN_PROGRESS) return false;
        if (e.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
          throw new Error('Google Play services is missing or out of date on this phone.');
        }
        // DEVELOPER_ERROR (code 10) almost always means the app's SHA-1 or package name
        // doesn't match the Android OAuth client in Google Cloud.
        throw new Error(`Google sign-in failed (${String(e.code)}). Check the Google Cloud setup.`);
      }
      throw e;
    }
  }, [save]);

  const signInWithProvider = useCallback(
    async (provider: BrowserProvider) => {
      const result = await runBrowserAuth((returnUrl) => startOAuthSignIn(provider, { returnUrl }));
      if (!result) return false;
      if (!result.token) throw new Error('Sign-in didn’t finish. Try again.');
      await save(result.token, result.user);
      return true;
    },
    [save],
  );

  const connectProvider = useCallback(async (provider: BrowserProvider) => {
    const result = await runBrowserAuth((returnUrl) => startConnectIdentity(provider, { returnUrl }));
    if (!result) return false;
    // Connecting can fill in a missing name or photo.
    await SecureStore.setItemAsync(USER_KEY, JSON.stringify(result.user));
    setState({ status: 'signedIn', user: result.user });
    await queryClient.invalidateQueries({ queryKey: getListIdentitiesQueryKey() });
    return true;
  }, []);

  const setUser = useCallback(async (user: User) => {
    await SecureStore.setItemAsync(USER_KEY, JSON.stringify(user));
    setState({ status: 'signedIn', user });
  }, []);

  const signInWithEmail = useCallback(
    async (email: string) => {
      const { token, user } = await signInDev({ email });
      await save(token, user);
    },
    [save],
  );

  const signOut = useCallback(async () => {
    try {
      await endServerSession();
    } catch {
      // Already expired or offline — signing out locally is what matters.
    }
    if (GOOGLE_SIGN_IN_AVAILABLE) {
      try {
        const { GoogleSignin } = await import('@react-native-google-signin/google-signin');
        await GoogleSignin.signOut(); // so the account picker shows next time
      } catch {
        // Not signed in with Google on this device.
      }
    }
    deleteSavedMealPhotos();
    forgetRemovedMeals();
    await clearLocal();
  }, [clearLocal]);

  const value = useMemo(
    () => ({
      state,
      signInWithGoogle,
      signInWithProvider,
      connectProvider,
      setUser,
      signInWithEmail,
      signOut,
    }),
    [state, signInWithGoogle, signInWithProvider, connectProvider, setUser, signInWithEmail, signOut],
  );

  return <SessionContext value={value}>{children}</SessionContext>;
}
