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
import { HandText, SegmentBar } from './hand-drawn';

/** A day's calories and macros in a small space, for the shared story picture. Today has CalorieCard. */
export function SummaryCard({ meals, intakes }: { meals: Meal[]; intakes: SupplementIntake[] }) {
  const colors = useColors();
  const styles = useStyles();
  const t = dayTotals(meals, intakes);

  return (
    <View
      style={styles.card}
      accessible
      accessibilityLabel={
        `${formatNumber(t.kcal)} of ${formatNumber(DAILY_KCAL_GOAL)} calories. ` +
        `Protein ${Math.round(t.proteinG)} grams, carbs ${Math.round(t.carbsG)} grams, fat ${Math.round(t.fatG)} grams, fiber ${Math.round(t.fiberG)} grams.`
      }>
      <View style={styles.kcalRow}>
        <HandText size={34}>
          {formatNumber(t.kcal)}
        </HandText>
        <AppText variant="caption" color="textSecondary" tabular>
          / {formatNumber(DAILY_KCAL_GOAL)} kcal
        </AppText>
      </View>

      <SegmentBar
        value={t.kcal}
        max={DAILY_KCAL_GOAL}
        segments={20}
        height={8}
        color={colors.accentFill}
      />

      <View style={styles.macros}>
        <Macro label="Protein" grams={t.proteinG} goal={DAILY_PROTEIN_GOAL} color={colors.protein} />
        <Macro label="Carbs" grams={t.carbsG} goal={DAILY_CARBS_GOAL} color={colors.carbs} />
        <Macro label="Fat" grams={t.fatG} goal={DAILY_FAT_GOAL} color={colors.fat} />
        <Macro label="Fiber" grams={t.fiberG} goal={DAILY_FIBER_GOAL} color={colors.fiber} />
      </View>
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
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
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
