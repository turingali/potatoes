import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { radius, spacing } from '@/constants/theme';
import { useGoals } from '@/lib/goals';
import { formatNumber } from '@/lib/meals';
import type { dayTotals } from '@/lib/nutrition';
import { themedStyles, useColors } from '@/lib/theme';

import { AppText } from './app-text';
import { SegmentBar } from './hand-drawn';

export function CalorieCard({ totals: t, isToday }: { totals: ReturnType<typeof dayTotals>; isToday: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const styles = useStyles();
  const goals = useGoals();
  const left = goals.kcal - t.kcal;
  const amount = formatNumber(Math.abs(left));
  const meaning = left < 0 ? 'over your goal' : isToday ? 'left to eat' : 'under your goal';
  const missing = missingCalories(t.itemsMissingKcal, t.supplementsMissingKcal);
  const macros = [
    { label: 'Protein', grams: t.proteinG, goal: goals.proteinG, color: 'protein' },
    { label: 'Carbs', grams: t.carbsG, goal: goals.carbsG, color: 'carbs' },
    { label: 'Fat', grams: t.fatG, goal: goals.fatG, color: 'fat' },
    { label: 'Fiber', grams: t.fiberG, goal: goals.fiberG, color: 'fiber' },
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
      style={styles.card}
      accessible
      accessibilityLabel={
        `${formatNumber(t.kcal)} of ${formatNumber(goals.kcal)} calories, ${amount} ${meaning}. ` +
        `${summary} ${missing}`
      }>
      {expanded ? (
        <AppText variant="label">{formatNumber(t.kcal)} / {formatNumber(goals.kcal)} kcal</AppText>
      ) : null}
      <View style={styles.macros}>
        {macros.map(macro => <Macro key={macro.color} {...macro} expanded={expanded} isToday={isToday} />)}
      </View>

      {missing ? (
        <AppText variant="caption" color="textSecondary">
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
  color: 'protein' | 'carbs' | 'fat' | 'fiber';
  isToday: boolean;
};

function macroStatus(grams: number, goal: number, isToday: boolean) {
  const left = goal - Math.round(grams);
  return left < 0 ? `${-left}g over` : left === 0 ? 'Goal met' : `${left}g ${isToday ? 'left' : 'under'}`;
}

function Macro({ expanded, label, grams, goal, color, isToday }: MacroProps) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <View style={styles.macro}>
      <View style={styles.track}>
        <SegmentBar value={grams} max={goal} segments={8} height={10} color={colors[color]} />
      </View>
      <AppText variant="caption" color="textSecondary" numberOfLines={1} adjustsFontSizeToFit>{label}</AppText>
      <AppText variant="heading" numberOfLines={1} adjustsFontSizeToFit>
        {Math.round(grams)}
        <AppText variant="caption" color="textSecondary">{expanded ? `/${goal}g` : 'g'}</AppText>
      </AppText>
      {expanded ? (
        <AppText variant="caption" color="textSecondary" numberOfLines={1} adjustsFontSizeToFit>
          {macroStatus(grams, goal, isToday)}
        </AppText>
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
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.sm,
    gap: spacing.sm,
    alignItems: 'center',
    marginBottom: -spacing.sm,
  },
  macros: {
    alignSelf: 'stretch',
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
    marginHorizontal: spacing.xs,
    marginBottom: spacing.xs,
  },
}));
