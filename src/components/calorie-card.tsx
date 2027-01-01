import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { border, faded, spacing } from '@/constants/theme';
import { useGoals } from '@/lib/goals';
import { formatNumber } from '@/lib/meals';
import type { dayTotals } from '@/lib/nutrition';
import { themedStyles } from '@/lib/theme';

import { AppText } from './app-text';

export function CalorieCard({ totals: t, isToday }: { totals: ReturnType<typeof dayTotals>; isToday: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const styles = useStyles();
  const goals = useGoals();
  const left = goals.kcal - t.kcal;
  const amount = formatNumber(Math.abs(left));
  const meaning = left < 0 ? 'over your goal' : isToday ? 'left to eat' : 'under your goal';
  const missing = missingCalories(t.itemsMissingKcal, t.supplementsMissingKcal);
  const macros = [
    { label: 'Protein', grams: t.proteinG, goal: goals.proteinG },
    { label: 'Carbs', grams: t.carbsG, goal: goals.carbsG },
    { label: 'Fat', grams: t.fatG, goal: goals.fatG },
    { label: 'Fiber', grams: t.fiberG, goal: goals.fiberG },
  ] as const;
  const summary = macros.map(({ label, grams, goal }) =>
    `${label} ${Math.round(grams)} of ${goal} grams${expanded ? `, ${macroStatus(grams, goal, isToday)}` : ''}.`
  ).join(' ');

  return (
    <Pressable
      onPress={() => setExpanded(!expanded)}
      accessibilityRole="button"
      accessibilityState={{ expanded }}
      accessibilityHint="Toggle daily goals and remaining amounts"
      style={({ pressed }) => [styles.summary, pressed && styles.pressed]}
      accessible
      accessibilityLabel={
        `${formatNumber(t.kcal)} of ${formatNumber(goals.kcal)} calories, ${amount} ${meaning}. ` +
        `${summary} ${missing}`
      }>
      {expanded ? (
        <AppText variant="label" color="onBackdrop">{formatNumber(t.kcal)} / {formatNumber(goals.kcal)} kcal</AppText>
      ) : null}
      <View style={styles.macros}>
        {macros.map((macro, index) => (
          <Macro key={macro.label} {...macro} divider={index > 0} expanded={expanded} isToday={isToday} />
        ))}
      </View>

      {missing ? (
        <AppText variant="caption" color="onBackdrop">
          {missing}
        </AppText>
      ) : null}
    </Pressable>
  );
}

type MacroProps = {
  expanded: boolean;
  label: string;
  grams: number;
  goal: number;
  divider: boolean;
  isToday: boolean;
};

function macroStatus(grams: number, goal: number, isToday: boolean) {
  const left = goal - Math.round(grams);
  return left < 0 ? `${-left}g over` : left === 0 ? 'Goal met' : `${left}g ${isToday ? 'left' : 'under'}`;
}

function Macro({ expanded, label, grams, goal, divider, isToday }: MacroProps) {
  const styles = useStyles();
  return (
    <View style={[styles.macro, divider && styles.divider]}>
      <AppText variant="heading" color="onBackdrop" numberOfLines={1} adjustsFontSizeToFit>
        {Math.round(grams)}g
      </AppText>
      <AppText variant="caption" color="onBackdrop" numberOfLines={1} adjustsFontSizeToFit>{label}</AppText>
      {expanded ? (
        <>
          <AppText variant="label" color="onBackdrop" numberOfLines={1} adjustsFontSizeToFit>Goal {goal}g</AppText>
          <AppText variant="caption" color="onBackdrop" numberOfLines={1} adjustsFontSizeToFit>
            {macroStatus(grams, goal, isToday)}
          </AppText>
        </>
      ) : null}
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
  summary: {
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.sm,
    gap: spacing.sm,
    alignItems: 'center',
  },
  pressed: { opacity: faded.pressed },
  macros: {
    alignSelf: 'stretch',
    flexDirection: 'row',
  },
  macro: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: spacing.xs,
  },
  divider: {
    borderLeftColor: `${colors.onBackdrop}40`,
    borderLeftWidth: border.hold,
  },
}));
