import { StyleSheet, View } from 'react-native';

import { spacing } from '@/constants/theme';
import { useColors } from '@/lib/theme';

import { AppText } from './app-text';
import { HandText } from './hand-drawn';
import { MACROS } from './nutrition-fields';

type Grams = { proteinG: number; carbsG: number; fatG: number; fiberG: number };

/** ● P 12g  ● C 40g  ● F 4g  ● Fib 6g — a food's or meal's macros at a glance. */
export function MacroLine({ grams }: { grams: Grams }) {
  const colors = useColors();
  return (
    <View style={styles.row} importantForAccessibility="no-hide-descendants">
      {MACROS.map(({ field, short, color }) => (
        <View key={field} style={styles.macro}>
          <View style={[styles.dot, { backgroundColor: colors[color] }]} />
          <AppText variant="caption" color="textSecondary">
            {short}
          </AppText>
          <AppText variant="caption">
            {Math.round(grams[field])}g
          </AppText>
        </View>
      ))}
    </View>
  );
}

/** The same four with their names written out, handwritten like the calories on the meal's photo. */
export function MacroColumns({ grams }: { grams: Grams }) {
  return (
    <View style={styles.columns} importantForAccessibility="no-hide-descendants">
      {MACROS.map(({ field, label, color }) => (
        <View key={field} style={styles.column}>
          <HandText size={28} color={color} maxFontSizeMultiplier={1.2}>
            {`${Math.round(grams[field])}g`}
          </HandText>
          <AppText variant="caption" color="textSecondary" maxFontSizeMultiplier={1.6}>
            {label}
          </AppText>
        </View>
      ))}
    </View>
  );
}

export function macroA11y(g: Grams) {
  return `protein ${Math.round(g.proteinG)} grams, carbs ${Math.round(g.carbsG)} grams, fat ${Math.round(g.fatG)} grams, fiber ${Math.round(g.fiberG)} grams`;
}

const styles = StyleSheet.create({
  columns: {
    flexDirection: 'row',
  },
  column: {
    flex: 1,
    alignItems: 'center',
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: spacing.md,
    rowGap: 2,
  },
  macro: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
});
