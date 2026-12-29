import { StyleSheet, View } from 'react-native';

import { spacing } from '@/constants/theme';
import { useColors } from '@/lib/theme';

import { AppText } from './app-text';
import { MACROS } from './nutrition-fields';

type Grams = { proteinG: number; carbsG: number; fatG: number; fiberG: number };

/** ● P 12g  ● C 40g  ● F 4g  ● Fib 6g — a food's or meal's macros at a glance. `full` writes the names out, centred. */
export function MacroLine({ grams, full }: { grams: Grams; full?: boolean }) {
  const colors = useColors();
  return (
    <View style={[styles.row, full && styles.centred]} importantForAccessibility="no-hide-descendants">
      {MACROS.map(({ field, label, short, color }) => (
        <View key={field} style={styles.macro}>
          <View style={[styles.dot, { backgroundColor: colors[color] }]} />
          <AppText variant="caption" color="textSecondary">
            {full ? label : short}
          </AppText>
          <AppText variant="caption">
            {Math.round(grams[field])}g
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
  centred: {
    justifyContent: 'center',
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
