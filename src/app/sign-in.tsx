import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { describeError } from '@/api/client';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { PixelText, Sprite } from '@/components/pixel';
import { TextField } from '@/components/text-field';
import { colors, radius, spacing } from '@/constants/theme';
import { GOOGLE_SIGN_IN_AVAILABLE, useSession } from '@/lib/session';

export default function SignInScreen() {
  const insets = useSafeAreaInsets();
  const { signInWithGoogle, signInWithEmail } = useSession();
  const [busy, setBusy] = useState<'google' | 'email' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState('');

  const run = async (kind: 'google' | 'email', action: () => Promise<unknown>) => {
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
        <Sprite name="banana" scale={8} />
        <PixelText size={24} bold style={styles.wordmark}>
          POTATOES
        </PixelText>
        <AppText variant="body" color="textSecondary" style={styles.tagline}>
          Track what you eat. Earn buffs. Beat the weekly boss.
        </AppText>
      </View>

      <View style={styles.actions}>
        {GOOGLE_SIGN_IN_AVAILABLE ? (
          <Pressable
            onPress={() => run('google', signInWithGoogle)}
            disabled={busy !== null}
            accessibilityRole="button"
            accessibilityLabel="Continue with Google"
            accessibilityState={{ busy: busy === 'google', disabled: busy !== null }}
            style={({ pressed }) => [styles.google, pressed && styles.googlePressed]}>
            {busy === 'google' ? (
              <ActivityIndicator color={colors.onAccent} />
            ) : (
              <>
                <View style={styles.gBadge}>
                  <AppText variant="label" style={styles.gLetter}>
                    G
                  </AppText>
                </View>
                <AppText variant="label" color="onAccent">
                  Continue with Google
                </AppText>
              </>
            )}
          </Pressable>
        ) : null}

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
          New here? Signing in creates your account.
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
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
  wordmark: {
    marginTop: spacing.sm,
    letterSpacing: 2,
  },
  tagline: {
    textAlign: 'center',
    maxWidth: 280,
  },
  actions: {
    gap: spacing.md,
  },
  google: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    minHeight: 52,
    borderRadius: radius.md,
    backgroundColor: colors.text,
  },
  googlePressed: {
    opacity: 0.85,
  },
  gBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gLetter: {
    color: '#4285F4',
    lineHeight: 18,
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
});
