import { useLocalSearchParams, useRouter } from 'expo-router';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useListRecipes, useListSavedMeals } from '@/api/generated/endpoints';
import type { SavedMeal } from '@/api/generated/model';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { GentleError } from '@/components/gentle-error';
import { AddRow, ListGroup, ListRow } from '@/components/list-group';
import { RecipeList } from '@/components/recipe-list';
import { SegmentedControl } from '@/components/segmented-control';
import { Skeleton } from '@/components/skeleton';
import { useTabBarSpace } from '@/components/tab-bar';
import { colors, radius, spacing } from '@/constants/theme';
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
      <AppText variant="title" accessibilityRole="header">
        Saved
      </AppText>

      <SegmentedControl<SavedSection>
        segments={[
          { key: 'meals', label: 'Meals', count: meals.data?.savedMeals.length },
          { key: 'recipes', label: 'Recipes', count: recipes.data?.recipes.length },
        ]}
        selected={section}
        onSelect={(key) => router.setParams({ tab: key === 'recipes' ? 'recipes' : undefined })}
      />

      {/* Keyed by tab so switching crossfades instead of jumping. */}
      <Animated.View key={section} entering={FadeIn.duration(160)}>
        {section === 'recipes' ? (
          <RecipeList
            recipes={recipes.data?.recipes}
            pending={recipes.isPending}
            error={recipes.error}
            retry={() => void recipes.refetch()}
            onImport={importRecipe}
          />
        ) : meals.isPending ? (
          <ListGroup>
            {Array.from({ length: 3 }, (_, i) => (
              <View key={i} style={styles.skeletonRow}>
                <Skeleton height={14} width="55%" rounded={radius.sm} />
                <Skeleton height={12} width="80%" rounded={radius.sm} />
              </View>
            ))}
          </ListGroup>
        ) : meals.isError ? (
          <GentleError plain title="Your meals didn’t load" body="Pull down to refresh, or try again in a moment.">
            <Button label="Try again" icon="refresh" variant="secondary" compact onPress={() => void meals.refetch()} />
          </GentleError>
        ) : meals.data.savedMeals.length === 0 ? (
          <GentleError
            plain
            sprite="potato"
            title="No saved meals yet"
            body="Save meals you eat often, or save a recipe as a meal. Then log them in one tap.">
            <Button label="New saved meal" icon="add" compact onPress={createSaved} />
          </GentleError>
        ) : (
          <ListGroup>
            {meals.data.savedMeals.map((s) => (
              <SavedMealRow key={s.id} saved={s} onLog={() => logSaved(s)} onEdit={() => editSaved(s)} />
            ))}
            <AddRow label="New saved meal" onPress={createSaved} />
          </ListGroup>
        )}
      </Animated.View>
    </ScrollView>
  );
}

/** A saved meal: tap to log it now; the pencil edits it. */
function SavedMealRow({ saved, onLog, onEdit }: { saved: SavedMeal; onLog: () => void; onEdit: () => void }) {
  const items = saved.items.map((i) => i.name).join(', ');
  const hasKcal = saved.totals.itemsMissingKcal < saved.items.length;
  const kcal = hasKcal ? `${formatNumber(Math.round(saved.totals.kcal))} kcal` : undefined;
  return (
    <ListRow
      title={saved.name}
      subtitle={items}
      value={kcal}
      onPress={onLog}
      accessibilityLabel={`Log ${saved.name}${kcal ? `, ${kcal}` : ''}: ${items}`}
      accessibilityHint="Opens it ready to log"
      action={{ icon: 'edit', label: `Edit ${saved.name}`, onPress: onEdit }}
    />
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingHorizontal: spacing.lg,
    gap: spacing.lg,
  },
  skeletonRow: {
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
  },
});
