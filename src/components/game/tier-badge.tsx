import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { PixelText, Sprite } from '@/components/pixel';
import { spacing } from '@/constants/theme';
import { tierFor } from '@/lib/game';
import { useColors } from '@/lib/theme';

/** Streak + tier, e.g. [ingot] IRON · 5-day streak · 2 to Silver. */
export function TierBadge({ streak }: { streak: number }) {
  const colors = useColors();
  const { tier, next } = tierFor(streak);
  const label = tier
    ? `${tier.name} tier, ${streak}-day streak${next ? `, ${next.min - streak} days to ${next.name}` : ''}`
    : 'No streak yet. Log a meal to start one.';
  return (
    <View style={styles.tier} accessible accessibilityLabel={label}>
      <Sprite name="ingot" scale={2} palette={tier?.palette} silhouette={tier ? undefined : colors.border} />
      <PixelText size={8} bold color={tier ? 'text' : 'textTertiary'}>
        {tier ? tier.name.toUpperCase() : 'NO TIER'}
      </PixelText>
      <AppText variant="caption" color="textSecondary" tabular>
        {tier
          ? `${streak}-day streak${next ? ` · ${next.min - streak} to ${next.name}` : ''}`
          : 'Log a meal to start a streak'}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  tier: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
});
