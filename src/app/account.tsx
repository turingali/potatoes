import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { describeError } from '@/api/client';
import {
  disconnectIdentity,
  getListIdentitiesQueryKey,
  useGetAuthProviders,
  useListIdentities,
} from '@/api/generated/endpoints';
import { AppIconPicker } from '@/components/app-icon-picker';
import { AppText } from '@/components/app-text';
import { AppVersion } from '@/components/app-version';
import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { CookBadge } from '@/components/cook-badge';
import { showAlert } from '@/components/dialog';
import { SheetFrame } from '@/components/sheet-frame';
import { Skeleton } from '@/components/skeleton';
import { ThemePicker } from '@/components/theme-picker';
import { WidgetCard } from '@/components/widget-card';
import { radius, spacing } from '@/constants/theme';
import { useGoals } from '@/lib/goals';
import { formatNumber } from '@/lib/meals';
import { PROVIDER_LABELS, type BrowserProvider } from '@/lib/oauth';
import { useSession } from '@/lib/session';
import { themedStyles } from '@/lib/theme';

type Provider = 'google' | BrowserProvider;
const PROVIDERS: Provider[] = ['google', 'strava', 'chesscom'];

export default function AccountScreen() {
  const styles = useStyles();
  const { state, signOut, connectProvider } = useSession();
  const queryClient = useQueryClient();
  const router = useRouter();
  const goals = useGoals();
  const identities = useListIdentities();
  const available = useGetAuthProviders({ query: { staleTime: 5 * 60 * 1000 } }).data;
  const [busy, setBusy] = useState<Provider | 'signOut' | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Signing out swaps this screen away; render nothing for that last frame.
  if (state.status !== 'signedIn') return null;
  const { user } = state;

  const connected = new Set(identities.data?.identities.map((i) => i.provider));

  const act = async (kind: Provider | 'signOut', action: () => Promise<unknown>) => {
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

  const confirmDisconnect = (p: Provider) =>
    showAlert(
      `Disconnect ${PROVIDER_LABELS[p]}?`,
      `You won't be able to sign in to this account with ${PROVIDER_LABELS[p]} anymore. You can connect it again later.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: `Disconnect ${PROVIDER_LABELS[p]}`,
          style: 'destructive',
          onPress: () =>
            act(p, async () => {
              await disconnectIdentity(p);
              await queryClient.invalidateQueries({ queryKey: getListIdentitiesQueryKey() });
            }),
        },
      ],
    );

  const confirmSignOut = () =>
    showAlert('Sign out of potatoes?', 'Your meals stay saved. Sign in again to see them.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => act('signOut', signOut) },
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
          {user.email ? (
            <AppText variant="body" color="textSecondary" numberOfLines={1}>
              {user.email}
            </AppText>
          ) : null}
        </View>
      </View>

      <View style={styles.section}>
        <AppText variant="label" color="textSecondary" accessibilityRole="header">
          Daily goals
        </AppText>
        <View style={[styles.list, styles.row]}>
          <View style={styles.who}>
            <AppText variant="body">{formatNumber(goals.kcal)} kcal</AppText>
            <AppText variant="caption" color="textSecondary">
              Protein {goals.proteinG} g · Carbs {goals.carbsG} g{'\n'}Fat {goals.fatG} g · Fiber {goals.fiberG} g
            </AppText>
          </View>
          <Button
            label="Change"
            variant="secondary"
            compact
            onPress={() => router.push('/daily-goals')}
          />
        </View>
      </View>

      <ThemePicker />

      <AppIconPicker />

      <WidgetCard />

      <View style={styles.section}>
        <AppText variant="label" color="textSecondary" accessibilityRole="header">
          Tavern
        </AppText>
        <View style={[styles.list, styles.row]}>
          {user.username ? <CookBadge username={user.username} pictureUrl={user.pictureUrl} size={32} /> : null}
          <View style={styles.who}>
            <AppText variant="body">{user.username ? `@${user.username}` : 'No cook name yet'}</AppText>
            <AppText variant="caption" color="textSecondary">
              Your public name in the Tavern
            </AppText>
          </View>
          <Button
            label={user.username ? 'Change' : 'Choose'}
            variant="secondary"
            compact
            onPress={() => router.push('/cook-name')}
          />
        </View>
      </View>

      <View style={styles.section}>
        <AppText variant="label" color="textSecondary" accessibilityRole="header">
          Sign-in methods
        </AppText>
        <View style={styles.list}>
          {PROVIDERS.map((p, i) => {
            const isConnected = connected.has(p);
            const canConnect = p !== 'google' && available?.[p] !== false;
            return (
              <View key={p} style={[styles.row, i > 0 && styles.rowDivider]}>
                <View style={styles.who}>
                  <AppText variant="body">{PROVIDER_LABELS[p]}</AppText>
                  <AppText variant="caption" color="textSecondary">
                    {identities.isPending
                      ? ' '
                      : isConnected
                        ? 'Connected'
                        : canConnect || p === 'google'
                          ? 'Not connected'
                          : 'Coming soon'}
                  </AppText>
                </View>
                {identities.isPending ? (
                  <Skeleton width={96} height={36} />
                ) : isConnected ? (
                  <Button
                    label="Disconnect"
                    variant="ghost"
                    compact
                    loading={busy === p}
                    disabled={busy !== null || connected.size <= 1}
                    onPress={() => confirmDisconnect(p)}
                  />
                ) : p !== 'google' ? (
                  <Button
                    label="Connect"
                    variant="secondary"
                    compact
                    loading={busy === p}
                    disabled={busy !== null || !canConnect}
                    onPress={() => act(p, () => connectProvider(p))}
                  />
                ) : null}
              </View>
            );
          })}
        </View>
        {identities.isError ? (
          <AppText variant="caption" color="danger">
            {describeError(identities.error)}
          </AppText>
        ) : connected.size === 1 ? (
          <AppText variant="caption" color="textTertiary">
            Your only sign-in method can&apos;t be disconnected.
          </AppText>
        ) : null}
      </View>

      {error ? (
        <AppText variant="caption" color="danger" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}

      <Button label="Sign out" variant="ghost" loading={busy === 'signOut'} onPress={confirmSignOut} />

      <AppVersion />
    </SheetFrame>
  );
}

const useStyles = themedStyles((colors) => ({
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
  section: {
    gap: spacing.sm,
  },
  list: {
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    minHeight: 60,
  },
  rowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
}));
