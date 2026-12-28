import { StyleSheet, useWindowDimensions, View } from 'react-native';

import type { Meal, SupplementIntake } from '@/api/generated/model';
import { radius, spacing } from '@/constants/theme';
import { useGoals } from '@/lib/goals';
import { formatNumber } from '@/lib/meals';
import { dayTotals } from '@/lib/nutrition';
import { themedStyles, useColors } from '@/lib/theme';

import { AppText } from './app-text';
import { BananaMeter } from './banana-meter';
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
  const goals = useGoals();
  // Leaves room for a four-digit number beside it.
  const bananaWidth = Math.min(208, useWindowDimensions().width - 4 * spacing.lg - 116);
  const t = dayTotals(meals, intakes);
  const left = goals.kcal - t.kcal;
  const amount = formatNumber(Math.abs(left));
  const meaning = left < 0 ? 'over your goal' : isToday ? 'left to eat' : 'under your goal';
  const missing = missingCalories(t.itemsMissingKcal, t.supplementsMissingKcal);

  return (
    <View
      style={styles.card}
      accessible
      accessibilityLabel={
        `${formatNumber(t.kcal)} of ${formatNumber(goals.kcal)} calories, ${amount} ${meaning}. ` +
        `Protein ${Math.round(t.proteinG)} of ${goals.proteinG} grams, carbs ${Math.round(t.carbsG)} of ${goals.carbsG}, ` +
        `fat ${Math.round(t.fatG)} of ${goals.fatG}, fiber ${Math.round(t.fiberG)} of ${goals.fiberG}. ${missing}`
      }>
      <View style={styles.top}>
        <AppText variant="label">Calories</AppText>
        <AppText variant="caption" color="textSecondary" tabular>
          {formatNumber(t.kcal)} / {formatNumber(goals.kcal)} kcal
        </AppText>
      </View>

      <View style={styles.meter}>
        <BananaMeter progress={t.kcal / goals.kcal} width={bananaWidth} />
        <View style={styles.left}>
          <HandText size={56} maxFontSizeMultiplier={1.1} numberOfLines={1} adjustsFontSizeToFit>
            {amount}
          </HandText>
          <AppText variant="caption" color="textSecondary" maxFontSizeMultiplier={1.1} style={styles.meaning}>
            kcal {meaning}
          </AppText>
        </View>
      </View>

      <View style={styles.macros}>
        <Macro sketch="paneer" label="Protein" grams={t.proteinG} goal={goals.proteinG} color="protein" isToday={isToday} />
        <Macro sketch="bread" label="Carbs" grams={t.carbsG} goal={goals.carbsG} color="carbs" isToday={isToday} />
        <Macro sketch="avocado" label="Fat" grams={t.fatG} goal={goals.fatG} color="fat" isToday={isToday} />
        <Macro sketch="leaf" label="Fiber" grams={t.fiberG} goal={goals.fiberG} color="fiber" isToday={isToday} />
      </View>

      {missing ? (
        <AppText variant="caption" color="textSecondary">
          {missing}
        </AppText>
      ) : null}
    </View>
  );
}

type MacroProps = {
  sketch: SketchName;
  label: string;
  grams: number;
  goal: number;
  color: 'protein' | 'carbs' | 'fat' | 'fiber';
  isToday: boolean;
};

function Macro({ sketch, label, grams, goal, color, isToday }: MacroProps) {
  const colors = useColors();
  const styles = useStyles();
  const left = goal - Math.round(grams);
  const status = left < 0 ? `${-left}g over` : left === 0 ? 'Goal met' : `${left}g ${isToday ? 'left' : 'under'}`;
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
        <View style={[styles.fill, { width: `${Math.min(100, (grams / goal) * 100)}%`, backgroundColor: colors[color] }]} />
      </View>
      <AppText variant="caption" color="textSecondary" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
        {status}
      </AppText>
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  left: {
    flex: 1,
    alignItems: 'center',
  },
  meaning: {
    textAlign: 'center',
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
  },
}));
