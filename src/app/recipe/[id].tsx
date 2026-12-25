import { useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { describeError } from '@/api/client';
import { useGetRecipe } from '@/api/generated/endpoints';
import type { Recipe } from '@/api/generated/model';
import { PendingRecipe } from '@/components/recipe/pending-recipe';
import { ReadyRecipe } from '@/components/recipe/ready-recipe';
import { Skeleton } from '@/components/skeleton';
import { StateMessage } from '@/components/state-message';
import { radius, spacing } from '@/constants/theme';
import { track } from '@/lib/analytics';
import { RECIPES_KEY } from '@/lib/query-client';

/** How often to check on an import that's still running. */
const POLL_MS = 3000;

export default function RecipeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useGetRecipe(id, {
    query: { refetchInterval: (q) => (q.state.data?.status === 'processing' ? POLL_MS : false) },
  });
  const recipe = query.data;
  useImportFinished(recipe);

  return (
    <>
      <Stack.Screen options={{ title: recipe?.status === 'ready' ? recipe.title : 'Recipe' }} />
      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <StateMessage
          title="Couldn’t load this recipe"
          description={describeError(query.error)}
          action={{ label: 'Try again', icon: 'refresh', onPress: () => void query.refetch() }}
        />
      ) : query.data.status === 'ready' ? (
        <ReadyRecipe recipe={query.data} />
      ) : (
        <PendingRecipe recipe={query.data} />
      )}
    </>
  );
}

/** Refreshes the list and records the outcome when an import finishes while it's open. */
function useImportFinished(recipe: Recipe | undefined) {
  const queryClient = useQueryClient();
  const previous = useRef(recipe?.status);
  useEffect(() => {
    if (!recipe) return;
    if (previous.current === 'processing' && recipe.status !== 'processing') {
      void queryClient.invalidateQueries({ queryKey: RECIPES_KEY });
      track('recipe_imported', { ok: recipe.status === 'ready', failure: recipe.failure ?? undefined });
    }
    previous.current = recipe.status;
  }, [recipe, queryClient]);
}

function Loading() {
  return (
    <View style={styles.content}>
      <Skeleton height={220} rounded={radius.lg} />
      <Skeleton height={28} width="70%" />
      <Skeleton height={60} />
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.lg,
    gap: spacing.xl,
  },
});
