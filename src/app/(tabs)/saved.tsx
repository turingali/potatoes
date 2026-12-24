import { useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useListRecipes, useListSavedMeals } from '@/api/generated/endpoints';
import type { SavedMeal } from '@/api/generated/model';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { GentleError } from '@/components/gentle-error';
import { Icon } from '@/components/icon';
import { AddSlot, InventoryTabs, slotStyle } from '@/components/inventory-tabs';
import { PixelText } from '@/components/pixel';
import { RecipeList } from '@/components/recipe-list';
import { Skeleton } from '@/components/skeleton';
import { useTabBarSpace } from '@/components/tab-bar';
import { colors, spacing } from '@/constants/theme';
import { formatNumber, mealTypeForTime, toDayParam } from '@/lib/meals';

export type SavedSection = 'meals' | 'recipes';

/** Imports still running are checked on this often while the list is open. */
const POLL_MS = 5000;

/**
 * Saved meals and imported recipes, as two inventory tabs. The tab lives in the URL
 * (?tab=recipes) so the floating ＋ knows whether to add a meal or import a recipe.
 */
export default function SavedScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const tabBarSpace = useTabBarSpace();
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const section: SavedSection = tab === 'recipes' ? 'recipes' : 'meals';

  const meals = useListSavedMeals();
  const recipes = useListRecipes({
    query: {
      refetchInterval: (q) => (q.state.data?.recipes.some((r) => r.status === 'processing') ? POLL_MS : false),
    },
  });
  const active = section === 'recipes' ? recipes : meals;

  const createSaved = () => router.push('/saved-meal');
  const importRecipe = () => router.push('/import-recipe');
  const editSaved = (s: SavedMeal) => router.push({ pathname: '/saved-meal', params: { id: s.id } });
  const logSaved = (s: SavedMeal) => {
    const now = new Date();
    router.push({
      pathname: '/log-meal',
      params: { savedId: s.id, date: toDayParam(now), mealType: mealTypeForTime(now) },
    });
  };

  return (
    <ScrollView
      style={styles.screen}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.lg, paddingBottom: tabBarSpace }]}
      refreshControl={
        <RefreshControl
          refreshing={active.isRefetching}
          onRefresh={() => void active.refetch()}
          tintColor={colors.textSecondary}
        />
      }>
      <PixelText size={16} bold accessibilityRole="header">
        SAVED
      </PixelText>

      <InventoryTabs<SavedSection>
        tabs={[
          { key: 'meals', label: 'Meals', sprite: 'drumstick', count: meals.data?.savedMeals.length },
          { key: 'recipes', label: 'Recipes', sprite: 'scroll', count: recipes.data?.recipes.length },
        ]}
        selected={section}
        onSelect={(key) => router.setParams({ tab: key === 'recipes' ? 'recipes' : undefined })}>
        {section === 'recipes' ? (
          <RecipeList
            recipes={recipes.data?.recipes}
            pending={recipes.isPending}
            error={recipes.error}
            retry={() => void recipes.refetch()}
            onImport={importRecipe}
          />
        ) : meals.isPending ? (
          Array.from({ length: 3 }, (_, i) => <Skeleton key={i} height={72} rounded={0} />)
        ) : meals.isError ? (
          <GentleError title="Your pantry didn’t load" body="Pull down to refresh, or try again in a moment.">
            <Button label="Try again" icon="refresh" variant="secondary" onPress={() => void meals.refetch()} />
          </GentleError>
        ) : meals.data.savedMeals.length === 0 ? (
          <GentleError
            sprite="potato"
            title="No saved meals yet"
            body="Save meals you eat often, like your morning oats, or save a recipe as a meal. Then log them in one tap.">
            <Button label="Create a saved meal" icon="add" onPress={createSaved} />
          </GentleError>
        ) : (
          <>
            {meals.data.savedMeals.map((s) => (
              <SavedMealSlot key={s.id} saved={s} onLog={() => logSaved(s)} onEdit={() => editSaved(s)} />
            ))}
            <AddSlot label="New saved meal" onPress={createSaved} />
          </>
        )}
      </InventoryTabs>
    </ScrollView>
  );
}

/** A saved meal: tap to log it now; the pencil edits it. */
function SavedMealSlot({ saved, onLog, onEdit }: { saved: SavedMeal; onLog: () => void; onEdit: () => void }) {
  const items = saved.items.map((i) => i.name).join(', ');
  const hasKcal = saved.totals.itemsMissingKcal < saved.items.length;
  const kcal = hasKcal ? `${formatNumber(saved.totals.kcal)} kcal` : null;

  return (
    <View style={styles.slot}>
      <Pressable
        onPress={onLog}
        accessibilityRole="button"
        accessibilityLabel={`Log ${saved.name}${kcal ? `, ${kcal}` : ''}: ${items}`}
        accessibilityHint="Opens it ready to log"
        style={({ pressed }) => [styles.slotMain, pressed && styles.pressed]}>
        <View style={styles.titleRow}>
          <AppText variant="label" numberOfLines={1} style={styles.flex}>
            {saved.name}
          </AppText>
          {kcal ? (
            <PixelText size={8} bold color="wood">
              {kcal.toUpperCase()}
            </PixelText>
          ) : null}
        </View>
        <AppText variant="caption" color="textSecondary" numberOfLines={1}>
          {items}
        </AppText>
      </Pressable>
      <Pressable
        onPress={onEdit}
        hitSlop={4}
        accessibilityRole="button"
        accessibilityLabel={`Edit ${saved.name}`}
        style={({ pressed }) => [styles.editButton, pressed && styles.pressed]}>
        <Icon name="edit" size={18} color="textSecondary" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  flex: {
    flex: 1,
  },
  content: {
    paddingHorizontal: spacing.lg,
    gap: spacing.lg,
  },
  slot: {
    ...slotStyle,
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  slotMain: {
    flex: 1,
    gap: 2,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  editButton: {
    width: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderLeftWidth: 2,
    borderLeftColor: colors.border,
  },
  pressed: {
    backgroundColor: colors.surfaceMuted,
  },
});
