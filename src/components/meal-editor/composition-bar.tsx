import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { radius, spacing, type Colors } from '@/constants/theme';
import type { ItemFormValues } from '@/lib/meal-form';
import { parseNumber } from '@/lib/nutrition';
import { useColors } from '@/lib/theme';

// Wood and harvest shades that read on both themes; the first follows the theme.
const SWATCHES = ['#E3A932', '#A65A33', '#D9BC8C', '#8A6A45', '#E08A5A'];
/** Each food's colour in the "Made of" bar. */
export function swatchFor(index: number, colors: Colors) {
  const swatches = [colors.woodDark, ...SWATCHES];
  return swatches[index % swatches.length];
}

/**
 * How the meal's calories split across its foods, e.g. Oats 52% · Milk 30% · Whey 18%.
 * Shown once two or more foods have calories.
 */
export function CompositionBar({ items }: { items: ItemFormValues[] }) {
  const colors = useColors();
  const kcal = items.map((it) => Math.max(parseNumber(it.kcal) ?? 0, 0));
  const total = kcal.reduce((a, b) => a + b, 0);
  if (total === 0 || kcal.filter((k) => k > 0).length < 2) return null;

  const parts = items
    .map((it, i) => ({ name: it.name.trim() || 'Unnamed', kcal: kcal[i], color: swatchFor(i, colors) }))
    .filter((p) => p.kcal > 0);

  return (
    <View
      style={styles.composition}
      accessible
      accessibilityLabel={`Calories by food: ${parts.map((p) => `${p.name} ${Math.round((p.kcal / total) * 100)} percent`).join(', ')}`}>
      <View style={styles.compositionBar}>
        {parts.map((p) => (
          <View key={p.name + p.color} style={{ flex: p.kcal, backgroundColor: p.color }} />
        ))}
      </View>
      <View style={styles.legend}>
        {parts.map((p) => (
          <View key={p.name + p.color} style={styles.legendItem}>
            <View style={[styles.legendSwatch, { backgroundColor: p.color }]} />
            <AppText variant="caption" color="textSecondary" numberOfLines={1}>
              {p.name}
            </AppText>
            <AppText variant="caption" tabular>
              {Math.round((p.kcal / total) * 100)}%
            </AppText>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  composition: {
    gap: spacing.sm,
  },
  compositionBar: {
    flexDirection: 'row',
    height: 10,
    gap: 2,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: spacing.md,
    rowGap: spacing.xs,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  legendSwatch: {
    width: 10,
    height: 10,
    borderRadius: 2,
  },
});
