import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { HandText, Sketch } from '@/components/hand-drawn';
import { spacing } from '@/constants/theme';
import { tierFor } from '@/lib/game';

/** Streak + tier, e.g. [medal] Iron · 5-day streak · 2 to Silver. */
export function TierBadge({ streak }: { streak: number }) {
  const { tier, next } = tierFor(streak);
  const label = tier
    ? `${tier.name} tier, ${streak}-day streak${next ? `, ${next.min - streak} days to ${next.name}` : ''}`
    : 'No streak yet. Log a meal to start one.';
  return (
    <View style={styles.tier} accessible accessibilityLabel={label}>
      <Sketch name="medal" size={24} color={tier ? 'accent' : 'border'} />
      <HandText size={18} color={tier ? 'text' : 'textTertiary'}>
        {tier ? tier.name : 'No tier'}
      </HandText>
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
