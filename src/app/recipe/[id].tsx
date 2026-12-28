import { Redirect, Stack, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { withScreenTheme } from '@/components/screen-theme';
import { describeError } from '@/api/client';
import { useGetRecipe } from '@/api/generated/endpoints';
import { ReadyRecipe } from '@/components/recipe/ready-recipe';
import { Skeleton } from '@/components/skeleton';
import { StateMessage } from '@/components/state-message';
import { radius, spacing } from '@/constants/theme';

function RecipeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useGetRecipe(id, {
    query: { refetchOnMount: (q) => (q.state.data?.status === 'ready' ? true : 'always') },
  });
  const recipe = query.data;

  return (
    <>
      <Stack.Screen options={{ title: 'Recipe', headerShown: recipe?.status !== 'ready' || query.isError }} />
      {query.isPending || (query.isFetching && recipe?.status !== 'ready') ? (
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
        <Redirect href={{ pathname: '/import-recipe', params: { id } }} />
      )}
    </>
  );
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

export default withScreenTheme(RecipeScreen);
