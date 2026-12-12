import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { describeError } from '@/api/client';
import { AppText } from '@/components/app-text';
import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { SheetFrame } from '@/components/sheet-frame';
import { colors, radius, spacing } from '@/constants/theme';
import { useSession } from '@/lib/session';

export default function AccountScreen() {
  const { state, signOut } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Signing out swaps this screen away; render nothing for that last frame.
  if (state.status !== 'signedIn') return null;
  const { user } = state;

  const confirmSignOut = () =>
    Alert.alert('Sign out of potatoes?', `You'll need to sign in with Google again to see your meals.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out',
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          setError(null);
          try {
            await signOut();
          } catch (e) {
            setError(describeError(e));
            setBusy(false);
          }
        },
      },
    ]);

  return (
    <SheetFrame title="Account">
      <View style={styles.card}>
        <Avatar user={user} size={56} />
        <View style={styles.who}>
          {user.name ? (
            <AppText variant="heading" numberOfLines={1}>
              {user.name}
            </AppText>
          ) : null}
          <AppText variant="body" color="textSecondary" numberOfLines={1}>
            {user.email}
          </AppText>
        </View>
      </View>

      <Button label="Sign out" variant="danger" loading={busy} onPress={confirmSignOut} />
      {error ? (
        <AppText variant="caption" color="danger">
          {error}
        </AppText>
      ) : null}
    </SheetFrame>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    padding: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  who: {
    flex: 1,
    gap: 2,
  },
});
