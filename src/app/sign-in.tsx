import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { describeError } from '@/api/client';
import { useGetAuthProviders } from '@/api/generated/endpoints';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { CookieShape } from '@/components/cookie-shape';
import { HandText, Sketch } from '@/components/hand-drawn';
import { ProviderButton } from '@/components/provider-button';
import { TextField } from '@/components/text-field';
import { radius, spacing } from '@/constants/theme';
import { PROVIDER_LABELS, type BrowserProvider } from '@/lib/oauth';
import { GOOGLE_SIGN_IN_AVAILABLE, useSession } from '@/lib/session';
import { themedStyles } from '@/lib/theme';

type Busy = 'google' | BrowserProvider | 'email';

export default function SignInScreen() {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { signInWithGoogle, signInWithProvider, signInWithEmail } = useSession();
  // Unknown (loading/offline) counts as available; the server explains if it isn't.
  const providers = useGetAuthProviders({ query: { staleTime: 5 * 60 * 1000 } }).data;
  const [busy, setBusy] = useState<Busy | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState('');

  const run = async (kind: Busy, action: () => Promise<unknown>) => {
    setBusy(kind);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(describeError(e));
    } finally {
      setBusy(null);
    }
  };

  // Expo Go can't run Google Sign-In; dev builds can use either.
  const showDevSignIn = !GOOGLE_SIGN_IN_AVAILABLE || __DEV__;

  return (
    <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom + spacing.xl }]}>
      <View style={styles.hero}>
        <CookieShape size={164} color="#BDD943">
          <Sketch name="bananaWhole" size={120} />
        </CookieShape>
        <HandText size={64}>
          potatoes
        </HandText>
        <AppText variant="body" color="textSecondary" style={styles.tagline}>
          Track what you eat. Earn buffs. Beat the weekly boss.
        </AppText>
      </View>

      <View style={styles.actions}>
        {GOOGLE_SIGN_IN_AVAILABLE ? (
          <ProviderButton
            provider="google"
            label="Continue with Google"
            primary
            loading={busy === 'google'}
            disabled={busy !== null}
            onPress={() => run('google', signInWithGoogle)}
          />
        ) : null}
        {(['strava', 'chesscom'] as const).map((p) => (
          <ProviderButton
            key={p}
            provider={p}
            label={`Continue with ${PROVIDER_LABELS[p]}`}
            loading={busy === p}
            disabled={busy !== null}
            note={providers?.[p] === false ? 'Coming soon' : undefined}
            onPress={() => run(p, () => signInWithProvider(p))}
          />
        ))}

        {error ? (
          <AppText variant="caption" color="danger" accessibilityLiveRegion="polite" style={styles.center}>
            {error}
          </AppText>
        ) : null}

        {showDevSignIn ? (
          <View style={styles.dev}>
            <AppText variant="caption" color="textSecondary">
              Developer sign-in · local server with DEV_AUTH=1
            </AppText>
            <TextField
              label="Email"
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
            />
            <Button
              label="Sign in with email"
              variant="secondary"
              loading={busy === 'email'}
              disabled={busy !== null || email.trim() === ''}
              onPress={() => run('email', () => signInWithEmail(email.trim()))}
            />
          </View>
        ) : null}

        <AppText variant="caption" color="textTertiary" style={styles.center}>
          New here? Signing in creates your account. Already use potatoes? Sign in with Google, then
          connect Strava or Chess.com under Account.
        </AppText>
      </View>
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
    paddingHorizontal: spacing.xl,
    justifyContent: 'space-between',
  },
  hero: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
  },
  tagline: {
    textAlign: 'center',
    maxWidth: 280,
  },
  actions: {
    gap: spacing.md,
  },
  center: {
    textAlign: 'center',
  },
  dev: {
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderStyle: 'dashed',
  },
}));
