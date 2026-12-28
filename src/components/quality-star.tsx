import { View } from 'react-native';

import type { Totals } from '@/api/generated/model';
import { radius, spacing } from '@/constants/theme';
import { qualityStar } from '@/lib/tavern';
import { themedStyles } from '@/lib/theme';

import { HandText, Sketch } from './hand-drawn';

/** The dish's quality star, or nothing if it didn't earn one. */
export function QualityStar({ totals }: { totals: Totals }) {
  const styles = useStyles();
  const star = qualityStar(totals);
  if (!star) return null;
  return (
    <View style={styles.star} accessible accessibilityLabel={`${star.label}: ${star.reason}`}>
      <Sketch name="star" size={16} />
      <HandText size={16}>
        {star.tier.charAt(0).toUpperCase() + star.tier.slice(1)}
      </HandText>
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
  star: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceMuted,
  },
}));
