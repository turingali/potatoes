import { ScrollView, StyleSheet, View } from 'react-native';

import { useListSavedMeals } from '@/api/generated/endpoints';
import type { SavedMeal } from '@/api/generated/model';
import { AppText } from '@/components/app-text';
import { Chip } from '@/components/chip';
import { spacing } from '@/constants/theme';

/** Saved meals as quick-fill chips. Hidden when there are none. */
export function SavedMealPicker({ onPick }: { onPick: (saved: SavedMeal) => void }) {
  const query = useListSavedMeals();
  const saved = query.data?.savedMeals ?? [];
  if (saved.length === 0) return null;

  return (
    <View style={styles.section}>
      <AppText variant="heading" accessibilityRole="header">
        Saved meals
      </AppText>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.chipsRow}>
        {saved.map((s) => (
          <Chip
            key={s.id}
            label={s.name}
            accessibilityLabel={`Use saved meal ${s.name}, ${s.items.length} ${s.items.length === 1 ? 'food' : 'foods'}`}
            onPress={() => onPick(s)}
          />
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.sm,
  },
  chipsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
});
