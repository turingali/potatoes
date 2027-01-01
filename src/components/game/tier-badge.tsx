import { Pressable, StyleSheet } from 'react-native';

import { AppText } from '@/components/app-text';
import { showAlert } from '@/components/dialog';
import { Sketch } from '@/components/hand-drawn';
import { spacing } from '@/constants/theme';
import { tierFor } from '@/lib/game';

export function TierBadge({ streak }: { streak: number }) {
  const { tier, next } = tierFor(streak);
  const label = tier
    ? `${tier.name} tier, ${streak}-day streak${next ? `, ${next.min - streak} days to ${next.name}` : ''}`
    : 'No streak yet. Log a meal to start one.';
  return (
    <Pressable style={styles.tier} accessibilityRole="button" accessibilityLabel={label} onPress={() => showAlert('Streak', label)}>
      <Sketch name="medal" size={24} faded={!tier} />
      <AppText variant="label" color="onBackdrop" maxFontSizeMultiplier={1.2}>
        {streak} {streak === 1 ? 'day' : 'days'}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tier: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: 44 },
});
