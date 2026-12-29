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

/** The same four with their names, all handwritten, for writing on a meal's photo. */
export function MacroNotes({ grams }: { grams: Grams }) {
  return (
    <View style={styles.notes}>
      {MACROS.map(({ field, label, color }) => (
        <View key={field} style={styles.note}>
          <HandText size={27} color={color} maxFontSizeMultiplier={1.1}>
            {`${Math.round(grams[field])}g`}
          </HandText>
          <HandText size={18} color="textSecondary" maxFontSizeMultiplier={1.1}>
            {label}
          </HandText>
        </View>
      ))}
    </View>
  );
}

export function macroA11y(g: Grams) {
  return `protein ${Math.round(g.proteinG)} grams, carbs ${Math.round(g.carbsG)} grams, fat ${Math.round(g.fatG)} grams, fiber ${Math.round(g.fiberG)} grams`;
}

const styles = StyleSheet.create({
  notes: {
    alignSelf: 'stretch',
    flexDirection: 'row',
  },
  note: {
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
