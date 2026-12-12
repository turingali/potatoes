import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { PixelFrame, PixelText, Sprite } from '@/components/pixel';
import { useTabBarSpace } from '@/components/tab-bar';
import { BOARD } from '@/components/tavern-card';
import { TavernFeed } from '@/components/tavern-feed';
import { spacing } from '@/constants/theme';
import { mealTypeForTime, toDayParam } from '@/lib/meals';

export default function TavernScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const tabBarSpace = useTabBarSpace();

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
});
