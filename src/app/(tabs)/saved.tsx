import { useLocalSearchParams, useNavigation } from 'expo-router';

import { useListRecipes } from '@/api/generated/endpoints';
import { RecipeList } from '@/components/recipe-list';
import { SwipeTabs } from '@/components/swipe-tabs';
import { UsualMealList } from '@/components/usual-meal-list';
import { useRouter } from '@/lib/navigation';
import { useUsualMeals } from '@/lib/use-usual-meals';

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
  const recipes = useListRecipes({
    query: {
      refetchInterval: (q) => (q.state.data?.recipes.some((r) => r.status === 'processing') ? POLL_MS : false),
    },
  });
  const addRecipe = () => router.push('/write-recipe');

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
            <UsualMealList
              meals={usual.meals}
              pending={usual.pending}
              failed={usual.failed}
              refreshing={usual.refreshing}
              refresh={usual.refresh}
            />
          ),
        },
        {
          key: 'recipes',
          label: 'Recipes',
          count: recipes.data?.recipes.length,
          action: recipes.data?.recipes.length === 0 ? undefined : { label: '+ Add', hint: 'New recipe', onPress: addRecipe },
          page: (
            <RecipeList
              recipes={recipes.data?.recipes}
              pending={recipes.isPending}
              error={recipes.error}
              refreshing={recipes.isRefetching}
              refresh={() => void recipes.refetch()}
              onAdd={addRecipe}
            />
          ),
        },
      ]}
    />
  );
}
