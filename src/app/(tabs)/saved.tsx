import { useLocalSearchParams, useNavigation } from 'expo-router';
import type { ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet } from 'react-native';

import { useListRecipes, useListSavedMeals } from '@/api/generated/endpoints';
import { RecipeList } from '@/components/recipe-list';
import { SavedMealList } from '@/components/saved-meal-list';
import { SwipeTabs } from '@/components/swipe-tabs';
import { useTabBarSpace } from '@/components/tab-bar';
import { spacing } from '@/constants/theme';
import { useHideTabBarOnScroll } from '@/lib/hide-on-scroll';
import { useRouter } from '@/lib/navigation';
import { useColors } from '@/lib/theme';

type SavedTab = 'meals' | 'recipes';

/** Imports still running are checked on this often while the list is open. */
const POLL_MS = 5000;

/**
 * Saved meals and recipes, side by side. The tab lives in the URL (?tab=recipes) so the
 * floating ＋ knows whether to add a meal or a recipe.
 */
export default function SavedScreen() {
  const router = useRouter();
  const navigation = useNavigation<{ setParams: (params: { tab?: string }) => void }>();
  const { tab } = useLocalSearchParams<{ tab?: string }>();

  const meals = useListSavedMeals();
  const recipes = useListRecipes({
    query: {
      refetchInterval: (q) => (q.state.data?.recipes.some((r) => r.status === 'processing') ? POLL_MS : false),
    },
  });

  return (
    <SwipeTabs<SavedTab>
      selected={tab === 'recipes' ? 'recipes' : 'meals'}
      // Not router's: that changes whichever screen is open by the time the slide ends.
      onSelect={(key) => navigation.setParams({ tab: key === 'recipes' ? 'recipes' : undefined })}
      tabs={[
        {
          key: 'meals',
          label: 'Meals',
          count: meals.data?.savedMeals.length,
          action: { label: 'Add', hint: 'New saved meal', onPress: () => router.push('/saved-meal') },
          page: (
            <Page refreshing={meals.isRefetching} onRefresh={() => void meals.refetch()}>
              <SavedMealList
                meals={meals.data?.savedMeals}
                pending={meals.isPending}
                failed={meals.isError}
                retry={() => void meals.refetch()}
              />
            </Page>
          ),
        },
        {
          key: 'recipes',
          label: 'Recipes',
          count: recipes.data?.recipes.length,
          action: { label: 'Add', hint: 'New recipe', onPress: () => router.push('/write-recipe') },
          page: (
            <Page refreshing={recipes.isRefetching} onRefresh={() => void recipes.refetch()}>
              <RecipeList
                recipes={recipes.data?.recipes}
                pending={recipes.isPending}
                error={recipes.error}
                retry={() => void recipes.refetch()}
                onAdd={() => router.push('/write-recipe')}
              />
            </Page>
          ),
        },
      ]}
    />
  );
}

/** One tab's scrolling list, with pull to refresh. */
function Page({ children, refreshing, onRefresh }: { children: ReactNode; refreshing: boolean; onRefresh: () => void }) {
  const colors = useColors();
  const tabBarSpace = useTabBarSpace();
  const hideTabBar = useHideTabBarOnScroll();
  return (
    <ScrollView
      {...hideTabBar}
      style={styles.page}
      contentContainerStyle={[styles.content, { paddingBottom: tabBarSpace }]}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.textSecondary} />
      }>
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
  },
  content: {
    paddingTop: spacing.lg,
    paddingHorizontal: spacing.lg,
  },
});
