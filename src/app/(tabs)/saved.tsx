import { useFocusEffect, useLocalSearchParams, useNavigation } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet } from 'react-native';

import { useListRecipes } from '@/api/generated/endpoints';
import { RecipeList } from '@/components/recipe-list';
import { SwipeTabs } from '@/components/swipe-tabs';
import { useTabBarSpace } from '@/components/tab-bar';
import { UsualMealList } from '@/components/usual-meal-list';
import { spacing } from '@/constants/theme';
import { useHideTabBarOnScroll } from '@/lib/hide-on-scroll';
import { useRouter } from '@/lib/navigation';
import { useColors } from '@/lib/theme';
import { useUsualMeals } from '@/lib/use-usual-meals';
import { inOrder } from '@/lib/usual-meals';

type SavedTab = 'meals' | 'recipes';

/** Imports still running are checked on this often while the list is open. */
const POLL_MS = 5000;

/**
 * What you usually eat and your recipes, side by side. The tab lives in the URL (?tab=recipes).
 */
export default function SavedScreen() {
  const router = useRouter();
  const navigation = useNavigation<{ setParams: (params: { tab?: string }) => void }>();
  const { tab } = useLocalSearchParams<{ tab?: string }>();

  const usual = useUsualMeals();
  // Logging one changes which is eaten most. The order waits until you come back, so rows stay under your finger.
  const [order, setOrder] = useState<string[] | null>(null);
  useFocusEffect(useCallback(() => setOrder(null), []));
  if (!order && !usual.pending) setOrder(usual.meals.map((m) => m.key));
  const meals = order ? inOrder(usual.meals, order) : usual.meals;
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
          count: usual.pending ? undefined : usual.meals.length,
          page: (
            <Page refreshing={usual.refreshing} onRefresh={usual.refresh}>
              <UsualMealList meals={meals} pending={usual.pending} failed={usual.failed} retry={usual.refresh} />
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
