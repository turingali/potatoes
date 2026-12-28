import { useRouter } from 'expo-router';

import type { RecipeSummary } from '@/api/generated/model';
import { formatNumber } from '@/lib/meals';
import { FAILURE_COPY, formatServings } from '@/lib/recipes';

import { Button } from './button';
import { GentleError } from './gentle-error';
import { LoadingGrid, SavedGrid, SavedTile } from './saved-grid';

type Props = {
  recipes: RecipeSummary[] | undefined;
  pending: boolean;
  error: unknown;
  retry: () => void;
  onImport: () => void;
};

export function RecipeList({ recipes, pending, error, retry, onImport }: Props) {
  const router = useRouter();

  if (pending) {
    return <LoadingGrid />;
  }
  if (error || !recipes) {
    return (
      <GentleError plain title="Your recipes didn’t load" body="Pull down to refresh, or try again in a moment.">
        <Button label="Try again" icon="refresh" variant="secondary" compact onPress={retry} />
      </GentleError>
    );
  }
  if (recipes.length === 0) {
    return (
      <GentleError
        plain
        sketch="potato"
        title="No recipes yet"
        body="Share a cooking reel from Instagram to potatoes, and it becomes a recipe you can save as a meal.">
        <Button label="Import a recipe" icon="recipe" compact onPress={onImport} />
      </GentleError>
    );
  }
  return (
    <SavedGrid>
      {recipes.map((r, index) => (
        <RecipeTile
          key={r.id}
          index={index}
          recipe={r}
          onPress={() =>
            router.push({ pathname: r.status === 'ready' ? '/recipe/[id]' : '/import-recipe', params: { id: r.id } })
          }
        />
      ))}
    </SavedGrid>
  );
}

function RecipeTile({ recipe, index, onPress }: { recipe: RecipeSummary; index: number; onPress: () => void }) {
  const ready = recipe.status === 'ready';
  const cooking = recipe.status === 'processing';
  const perServing =
    ready && recipe.totals.itemsMissingKcal === 0
      ? formatNumber(Math.round(recipe.totals.kcal / recipe.servings))
      : undefined;
  const title = ready ? recipe.title : cooking ? 'New recipe' : 'Import paused';
  const status = cooking
    ? 'Cooking… about a minute'
    : recipe.status === 'failed'
      ? FAILURE_COPY[recipe.failure ?? 'error'].title
      : [formatServings(recipe.servings), recipe.source?.author ? `@${recipe.source.author}` : null]
          .filter(Boolean)
          .join(' · ');

  return (
    <SavedTile
      index={index}
      photo={recipe.cover}
      sketch={cooking ? 'pot' : ready ? 'scroll' : 'potatoSad'}
      title={title}
      subtitle={status}
      kcal={perServing}
      onPress={onPress}
      accessibilityLabel={[title, status, perServing ? `${perServing} kcal per serving` : null].filter(Boolean).join(', ')}
    />
  );
}
