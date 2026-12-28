import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { spacing, type ColorName } from '@/constants/theme';
import { formatNumber } from '@/lib/meals';
import { checkEnergy, parseNutrients } from '@/lib/nutrition';
import { useColors } from '@/lib/theme';

import { AppText } from './app-text';
import { Button } from './button';
import { TextField } from './text-field';

export type NutritionField = 'kcal' | 'proteinG' | 'carbsG' | 'fatG' | 'fiberG';
export type NutritionValues = Record<NutritionField, string>;

export const NUTRITION_FIELDS: NutritionField[] = ['kcal', 'proteinG', 'carbsG', 'fatG', 'fiberG'];

type Props = {
  values: NutritionValues;
  onChange: (field: NutritionField, value: string) => void;
  onBlur: (field: NutritionField) => void;
  errorFor: (field: NutritionField) => string | undefined;
};

export const MACROS: { field: Exclude<NutritionField, 'kcal'>; label: string; short: string; color: ColorName }[] = [
  { field: 'proteinG', label: 'Protein', short: 'P', color: 'protein' },
  { field: 'carbsG', label: 'Carbs', short: 'C', color: 'carbs' },
  { field: 'fatG', label: 'Fat', short: 'F', color: 'fat' },
  { field: 'fiberG', label: 'Fiber', short: 'Fib', color: 'fiber' },
];

/** Like a nutrition label: calories on top, then the four macros side by side. */
export function NutritionFields({ values, onChange, onBlur, errorFor }: Props) {
  const colors = useColors();
  const { width, fontScale } = useWindowDimensions();
  const stacked = width < 396 * fontScale;
  return (
    <View style={styles.grid}>
      <TextField
        label="Calories"
        value={values.kcal}
        onChangeText={(t) => onChange('kcal', t)}
        onBlur={() => onBlur('kcal')}
        error={errorFor('kcal')}
        keyboardType="number-pad"
        placeholder="0"
        suffix="kcal"
      />
      <View style={styles.row}>
        {MACROS.map(({ field, label, color }) => (
          <View key={field} style={[styles.cell, stacked && styles.half]}>
            <TextField
              compact
              dotColor={colors[color]}
              label={label}
              value={values[field]}
              onChangeText={(t) => onChange(field, t)}
              onBlur={() => onBlur(field)}
              error={errorFor(field)}
              keyboardType="decimal-pad"
              placeholder="0"
              suffix="g"
            />
          </View>
        ))}
      </View>
      <EnergyHint values={values} onUseEstimate={(kcal) => onChange('kcal', String(kcal))} />
    </View>
  );
}

/**
 * Checks calories against protein, carbs and fat (4/4/9 kcal per gram). Only a hint: labels
 * round and count fiber differently, so nothing is changed unless you tap the button.
 */
function EnergyHint({ values, onUseEstimate }: { values: NutritionValues; onUseEstimate: (kcal: number) => void }) {
  const check = checkEnergy(parseNutrients(values));
  if (check.kind === 'ok') return null;
  const estimate = `about ${formatNumber(check.estimate)} kcal`;
  const message =
    check.kind === 'missing'
      ? `No calories entered. The protein, carbs and fat add up to ${estimate}.`
      : `The protein, carbs and fat add up to ${estimate}, ${check.kind === 'low' ? 'more' : 'less'} than the calories entered. Check the label, maybe a number is in the wrong box.`;
  return (
    <View style={styles.hint} accessibilityLiveRegion="polite">
      <AppText variant="caption" color="danger">
        {message}
      </AppText>
      {check.kind === 'missing' ? (
        <Button
          label={`Use ${formatNumber(check.estimate)} kcal`}
          variant="secondary"
          compact
          onPress={() => onUseEstimate(check.estimate)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    gap: spacing.md,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  cell: {
    flexDirection: 'row',
    flexGrow: 1,
    flexBasis: 0,
  },
  half: {
    flexBasis: '46%',
  },
  hint: {
    gap: spacing.sm,
    alignItems: 'flex-start',
  },
});
