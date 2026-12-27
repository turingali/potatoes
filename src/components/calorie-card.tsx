import { StyleSheet, useWindowDimensions, View } from 'react-native';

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
import { themedStyles } from '@/lib/theme';

import { AppText } from './app-text';
import { ArcMeter } from './arc-meter';
import { HandText, Sketch, type SketchName } from './hand-drawn';

/** The main card on Today: how many calories are left, and how far along each macro is. */
export function CalorieCard({
  meals,
  intakes,
  isToday,
}: {
  meals: Meal[];
  intakes: SupplementIntake[];
  isToday: boolean;
}) {
  const styles = useStyles();
  const meterWidth = Math.min(300, useWindowDimensions().width - 4 * spacing.lg);
  const t = dayTotals(meals, intakes);
  const left = DAILY_KCAL_GOAL - t.kcal;
  const amount = formatNumber(Math.abs(left));
  const meaning = left < 0 ? 'over your goal' : isToday ? 'left to eat' : 'under your goal';
  const missing = missingCalories(t.itemsMissingKcal, t.supplementsMissingKcal);

  return (
    <View
      style={styles.card}
      accessible
      accessibilityLabel={
        `${formatNumber(t.kcal)} of ${formatNumber(DAILY_KCAL_GOAL)} calories, ${amount} ${meaning}. ` +
        `Protein ${Math.round(t.proteinG)} of ${DAILY_PROTEIN_GOAL} grams, carbs ${Math.round(t.carbsG)} of ${DAILY_CARBS_GOAL}, ` +
        `fat ${Math.round(t.fatG)} of ${DAILY_FAT_GOAL}, fiber ${Math.round(t.fiberG)} of ${DAILY_FIBER_GOAL}. ${missing}`
      }>
      <View style={styles.top}>
        <AppText variant="label">Calories</AppText>
        <AppText variant="caption" color="textSecondary" tabular>
          {formatNumber(t.kcal)} / {formatNumber(DAILY_KCAL_GOAL)} kcal
        </AppText>
      </View>

      <View style={styles.meter}>
        <ArcMeter progress={Math.min(1, Math.max(0, t.kcal / DAILY_KCAL_GOAL))} width={meterWidth}>
          <HandText size={meterWidth / 5} maxFontSizeMultiplier={1.1}>
            {amount}
          </HandText>
          <AppText variant="caption" color="textSecondary" maxFontSizeMultiplier={1.1}>
            kcal {meaning}
          </AppText>
        </ArcMeter>
      </View>

      <View style={styles.macros}>
        <Macro sketch="drumstick" label="Protein" grams={t.proteinG} goal={DAILY_PROTEIN_GOAL} />
        <Macro sketch="bread" label="Carbs" grams={t.carbsG} goal={DAILY_CARBS_GOAL} />
        <Macro sketch="avocado" label="Fat" grams={t.fatG} goal={DAILY_FAT_GOAL} />
        <Macro sketch="leaf" label="Fiber" grams={t.fiberG} goal={DAILY_FIBER_GOAL} />
      </View>

      {missing ? (
        <AppText variant="caption" color="textSecondary">
          {missing}
        </AppText>
      ) : null}
    </View>
  );
}

function Macro({ sketch, label, grams, goal }: { sketch: SketchName; label: string; grams: number; goal: number }) {
  const styles = useStyles();
  return (
    <View style={styles.macro}>
      <Sketch name={sketch} size={34} />
      <AppText variant="caption" color="textSecondary" numberOfLines={1}>
        {label}
      </AppText>
      <AppText variant="label" tabular numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
        {Math.round(grams)}
        <AppText variant="caption" color="textTertiary" tabular>
          /{goal}g
        </AppText>
      </AppText>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${Math.min(100, (grams / goal) * 100)}%` }]} />
      </View>
    </View>
  );
}

/** Why the calories may be too low, or '' if every food has them. */
function missingCalories(foods: number, supplements: number) {
  return [
    foods > 0 && `${foods} ${foods === 1 ? 'food has' : 'foods have'} no calories`,
    supplements > 0 && `${supplements} ${supplements === 1 ? 'supplement adds' : 'supplements add'} macros but no calories`,
  ]
    .filter(Boolean)
    .join(' · ');
}

const useStyles = themedStyles((colors) => ({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.lg,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  meter: {
    alignItems: 'center',
  },
  macros: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  macro: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  track: {
    alignSelf: 'stretch',
    height: 6,
    marginTop: spacing.xs,
    marginHorizontal: spacing.xs,
    borderRadius: 3,
    overflow: 'hidden',
    backgroundColor: colors.surfaceMuted,
  },
  fill: {
    height: '100%',
    borderRadius: 3,
    backgroundColor: colors.accentFill,
  },
}));
