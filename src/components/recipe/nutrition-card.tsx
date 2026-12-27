import { StyleSheet, View } from 'react-native';

import type { Recipe } from '@/api/generated/model';
import { AppText } from '@/components/app-text';
import { macroA11y } from '@/components/macro-line';
import { radius, spacing } from '@/constants/theme';
import { formatNumber } from '@/lib/meals';
import { themedStyles, useColors } from '@/lib/theme';

/** Calories per serving up top, where they come from (a protein/carbs/fat bar), then each macro. */
export function NutritionCard({ recipe }: { recipe: Recipe }) {
  const colors = useColors();
  const styles = useStyles();
  const per = recipe.servings;
  const g = {
    proteinG: recipe.totals.proteinG / per,
    carbsG: recipe.totals.carbsG / per,
    fatG: recipe.totals.fatG / per,
    fiberG: recipe.totals.fiberG / per,
  };
  const kcal = recipe.totals.kcal / per;
  const hasKcal = recipe.totals.itemsMissingKcal < recipe.ingredients.length;
  // Share of energy from each macro (4/4/9 kcal per gram), for the bar.
  const energy = [
    { key: 'protein', value: g.proteinG * 4, color: colors.protein },
    { key: 'carbs', value: g.carbsG * 4, color: colors.carbs },
    { key: 'fat', value: g.fatG * 9, color: colors.fat },
  ];
  const energyTotal = energy.reduce((sum, e) => sum + e.value, 0);
  const macros = [
    { label: 'Protein', grams: g.proteinG, color: colors.protein },
    { label: 'Carbs', grams: g.carbsG, color: colors.carbs },
    { label: 'Fat', grams: g.fatG, color: colors.fat },
    { label: 'Fiber', grams: g.fiberG, color: colors.fiber },
  ];

  return (
    <View
      style={styles.nutrition}
      accessible
      accessibilityLabel={`Per serving: ${hasKcal ? `${Math.round(kcal)} calories, ` : 'calories unknown, '}${macroA11y(g)}`}>
      <View style={styles.kcalRow}>
        <AppText variant="title" tabular>
          {hasKcal ? formatNumber(Math.round(kcal)) : '–'}
        </AppText>
        <AppText variant="label" color="textSecondary" style={styles.flex}>
          kcal
        </AppText>
        <AppText variant="caption" color="textTertiary">
          per serving
        </AppText>
      </View>

      {energyTotal > 0 ? (
        <View style={styles.energyBar}>
          {energy.map((e) =>
            e.value > 0 ? <View key={e.key} style={{ flex: e.value / energyTotal, backgroundColor: e.color }} /> : null,
          )}
        </View>
      ) : null}

      <View style={styles.macros}>
        {macros.map((m) => (
          <View key={m.label} style={styles.macro}>
            <View style={styles.macroLabel}>
              <View style={[styles.macroDot, { backgroundColor: m.color }]} />
              <AppText variant="caption" color="textSecondary">
                {m.label}
              </AppText>
            </View>
            <AppText variant="label" tabular>
              {formatNumber(Math.round(m.grams * 10) / 10)} g
            </AppText>
          </View>
        ))}
      </View>

      {recipe.totals.itemsMissingKcal > 0 && hasKcal ? (
        <AppText variant="caption" color="textTertiary">
          A few ingredients have no calories yet, so this may run a little low.
        </AppText>
      ) : null}
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
  flex: {
    flex: 1,
  },
  nutrition: {
    gap: spacing.md,
    padding: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  kcalRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.xs,
  },
  energyBar: {
    flexDirection: 'row',
    height: 6,
    gap: 2,
    borderRadius: 3,
    overflow: 'hidden',
  },
  macros: {
    flexDirection: 'row',
  },
  macro: {
    flex: 1,
    gap: 2,
  },
  macroLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  macroDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
}));
