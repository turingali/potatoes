import { StyleSheet, View } from 'react-native';

import { colors, spacing } from '@/constants/theme';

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

export const MACROS: { field: Exclude<NutritionField, 'kcal'>; label: string; short: string; color: string }[] = [
  { field: 'proteinG', label: 'Protein', short: 'P', color: colors.protein },
  { field: 'carbsG', label: 'Carbs', short: 'C', color: colors.carbs },
  { field: 'fatG', label: 'Fat', short: 'F', color: colors.fat },
  { field: 'fiberG', label: 'Fiber', short: 'Fib', color: colors.fiber },
];

/** Like a nutrition label: calories on top, then the four macros side by side. */
export function NutritionFields({ values, onChange, onBlur, errorFor }: Props) {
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
          <TextField
            key={field}
            compact
            dotColor={color}
            label={label}
            value={values[field]}
            onChangeText={(t) => onChange(field, t)}
            onBlur={() => onBlur(field)}
            error={errorFor(field)}
            keyboardType="decimal-pad"
            placeholder="0"
            suffix="g"
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    gap: spacing.md,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
});
