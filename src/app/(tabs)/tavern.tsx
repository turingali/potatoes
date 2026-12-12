import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { CookBadge } from '@/components/cook-badge';
import { PixelFrame, PixelText, Sprite } from '@/components/pixel';
import { useTabBarSpace } from '@/components/tab-bar';
import { BOARD } from '@/components/tavern-card';
import { TavernFeed } from '@/components/tavern-feed';
import { colors, spacing } from '@/constants/theme';
import { mealTypeForTime, toDayParam } from '@/lib/meals';
import { useSession } from '@/lib/session';

export default function TavernScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const tabBarSpace = useTabBarSpace();
  const { state } = useSession();
  const username = state.status === 'signedIn' ? state.user.username : null;

  const logMeal = () =>
    router.push({
      pathname: '/log-meal',
      params: { date: toDayParam(new Date()), mealType: mealTypeForTime(new Date()) },
    });

  const header = (
    <View style={styles.header}>
      <PixelFrame contentStyle={styles.sign}>
        <Sprite name="mug" scale={4} />
        <View style={styles.signText}>
          <PixelText size={16} bold accessibilityRole="header">
            THE TAVERN
          </PixelText>
          <AppText variant="caption" color="textSecondary">
            Welcome, traveler. See what everyone’s cooking.
          </AppText>
        </View>
      </PixelFrame>

      {username ? (
        <View style={styles.you}>
          <CookBadge username={username} size={24} />
          <AppText variant="caption" color="textSecondary" style={styles.flex}>
            You’re <AppText variant="caption">@{username}</AppText>. Pin a dish from its meal sheet.
          </AppText>
        </View>
      ) : (
        <View style={styles.prompt}>
          <AppText variant="label">Pick a cook name to pin dishes</AppText>
          <AppText variant="caption" color="textSecondary">
            It’s how you appear here. Your real name, email and photo stay private.
          </AppText>
          <Button label="Choose cook name" compact onPress={() => router.push('/cook-name')} />
        </View>
      )}
    </View>
  );

  return (
    <TavernFeed
      header={header}
      paddingTop={insets.top + spacing.lg}
      paddingBottom={tabBarSpace}
      empty={{
        title: 'The board is empty',
        description: 'Be the first to pin a dish: log a meal and turn on “Pin to the Tavern”.',
        action: { label: 'Log a meal', onPress: logMeal },
      }}
    />
  );
}

const styles = StyleSheet.create({
  header: {
    gap: spacing.md,
  },
  sign: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    backgroundColor: BOARD.parchment,
  },
  signText: {
    flex: 1,
    gap: spacing.xs,
  },
  you: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  prompt: {
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: 12,
    backgroundColor: BOARD.parchment,
    borderWidth: 1,
    borderColor: BOARD.edge,
    alignItems: 'flex-start',
  },
  flex: {
    flex: 1,
    color: colors.textSecondary,
  },
});
