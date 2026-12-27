import { View } from 'react-native';

import type { Totals } from '@/api/generated/model';
import { radius, spacing } from '@/constants/theme';
import { qualityStar, STAR_PALETTES } from '@/lib/tavern';
import { themedStyles } from '@/lib/theme';

import { PixelText, Sprite } from './pixel';

/** The dish's quality star, or nothing if it didn't earn one. */
export function QualityStar({ totals }: { totals: Totals }) {
  const styles = useStyles();
  const star = qualityStar(totals);
  if (!star) return null;
  return (
    <View style={styles.star} accessible accessibilityLabel={`${star.label}: ${star.reason}`}>
      <Sprite name="star" scale={2} palette={STAR_PALETTES[star.tier]} />
      <PixelText size={7} bold>
        {star.tier.toUpperCase()}
      </PixelText>
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
  star: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceMuted,
  },
}));
