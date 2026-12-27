import { StyleSheet, View } from 'react-native';

import type { Meal, SupplementIntake } from '@/api/generated/model';
import {
  DAILY_CARBS_GOAL,
  DAILY_FAT_GOAL,
  DAILY_FIBER_GOAL,
  DAILY_KCAL_GOAL,
  DAILY_PROTEIN_GOAL,
} from '@/constants/goals';
import { radius, spacing } from '@/constants/theme';
import { formatNumber } from '@/lib/meals';
import { dayTotals } from '@/lib/nutrition';
import { themedStyles, useColors } from '@/lib/theme';

import { AppText } from './app-text';
import { PixelText, SegmentBar } from './pixel';

/**
 * Daily totals from meals and supplements taken: calories against the goal, plus macros.
 * `compact` is a tighter version (used on the shared story picture).
 */
export function SummaryCard({
  meals,
  intakes,
  compact,
}: {
  meals: Meal[];
  intakes: SupplementIntake[];
  compact?: boolean;
}) {
  const colors = useColors();
  const styles = useStyles();
  const t = dayTotals(meals, intakes);
  const over = t.kcal - DAILY_KCAL_GOAL;

  return (
    <View
      style={[styles.card, compact && styles.cardCompact]}
      accessible
      accessibilityLabel={
        `${formatNumber(t.kcal)} of ${formatNumber(DAILY_KCAL_GOAL)} calories. ` +
        `Protein ${Math.round(t.proteinG)} grams, carbs ${Math.round(t.carbsG)} grams, fat ${Math.round(t.fatG)} grams, fiber ${Math.round(t.fiberG)} grams.`
      }>
      <View style={styles.kcalRow}>
        <PixelText size={compact ? 24 : 32} bold>
          {formatNumber(t.kcal)}
        </PixelText>
        <AppText variant={compact ? 'caption' : 'body'} color="textSecondary" tabular>
          / {formatNumber(DAILY_KCAL_GOAL)} kcal
        </AppText>
      </View>

      <SegmentBar
        value={t.kcal}
        max={DAILY_KCAL_GOAL}
        segments={20}
        height={compact ? 8 : 12}
        color={colors.accent}
        overColor={colors.danger}
      />

      <View style={styles.macros}>
        <Macro label="Protein" grams={t.proteinG} goal={DAILY_PROTEIN_GOAL} color={colors.protein} />
        <Macro label="Carbs" grams={t.carbsG} goal={DAILY_CARBS_GOAL} color={colors.carbs} />
        <Macro label="Fat" grams={t.fatG} goal={DAILY_FAT_GOAL} color={colors.fat} />
        <Macro label="Fiber" grams={t.fiberG} goal={DAILY_FIBER_GOAL} color={colors.fiber} />
      </View>

      {!compact && (over > 0 || t.itemsMissingKcal > 0 || t.supplementsMissingKcal > 0) ? (
        <AppText variant="caption" color="textSecondary">
          {[
            over > 0 && `${formatNumber(over)} kcal over your goal`,
            t.itemsMissingKcal > 0 &&
              `${t.itemsMissingKcal} ${t.itemsMissingKcal === 1 ? 'food has' : 'foods have'} no calories`,
            t.supplementsMissingKcal > 0 &&
              `${t.supplementsMissingKcal} ${t.supplementsMissingKcal === 1 ? 'supplement adds' : 'supplements add'} macros but no calories`,
          ]
            .filter(Boolean)
            .join(' · ')}
        </AppText>
      ) : null}
    </View>
  );
}

function Macro({ label, grams, goal, color }: { label: string; grams: number; goal: number; color: string }) {
  const styles = useStyles();
  return (
    <View style={styles.macro}>
      <AppText variant="caption" color="textSecondary" numberOfLines={1}>
        {label}
      </AppText>
      {/* Bar right under the one-line label, so all four bars sit on the same line. */}
      <SegmentBar value={grams} max={goal} segments={5} height={6} color={color} />
      <AppText variant="label" tabular numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
        {Math.round(grams)}
        <AppText variant="caption" color="textTertiary" tabular>
          /{goal}g
        </AppText>
      </AppText>
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  cardCompact: {
    padding: spacing.md,
    gap: spacing.sm,
    borderRadius: radius.md,
  },
  kcalRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.sm,
  },
  macros: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  macro: {
    flex: 1,
    gap: spacing.xs,
  },
}));
