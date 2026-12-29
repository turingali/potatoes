import { useQueryClient } from '@tanstack/react-query';
import { Redirect } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import { describeError } from '@/api/client';
import { getGetRecipeQueryKey, useGetRecipe, useRetryRecipe } from '@/api/generated/endpoints';
import type { Recipe } from '@/api/generated/model';
import { Button } from '@/components/button';
import { CookingLoader } from '@/components/cooking-loader';
import { showAlert } from '@/components/dialog';
import { GentleError } from '@/components/gentle-error';
import { SheetFrame } from '@/components/sheet-frame';
import { track } from '@/lib/analytics';
import { useRouter } from '@/lib/navigation';
import { RECIPES_KEY } from '@/lib/query-client';
import { FAILURE_COPY, pickVideo, retryWithVideo, WRITTEN_FAILURE_COPY } from '@/lib/recipes';

import { SourceLink } from './source-link';
import { useDeleteAndClose } from './use-recipe-actions';

type Props = {
  id: string;
  /** Goes back to what the person wrote, when no recipe could be found in it. */
  onRewrite?: () => void;
};

/** How often to look again. Reading what someone wrote takes seconds; a video takes a minute. */
const pollEvery = (recipe: Recipe) => (recipe.written ? 1000 : 3000);

/** Still being made, or it failed. */
export function PendingRecipe({ id, onRewrite }: Props) {
  const queryClient = useQueryClient();
  const query = useGetRecipe(id, {
    query: {
      staleTime: 0,
      refetchInterval: (q) => (q.state.data?.status === 'processing' ? pollEvery(q.state.data) : false),
    },
  });
  const recipe = query.data;
  const previous = useRef(recipe?.status);
  useEffect(() => {
    if (!recipe) return;
    if (previous.current === 'processing' && recipe.status !== 'processing') {
      void queryClient.invalidateQueries({ queryKey: RECIPES_KEY });
      track('recipe_imported', { ok: recipe.status === 'ready', failure: recipe.failure ?? undefined });
    }
    previous.current = recipe.status;
  }, [recipe, queryClient]);

  if (!recipe && query.isError) {
    return (
      <SheetFrame title="Import a recipe">
        <GentleError title="Couldn’t check this import" body={describeError(query.error)}>
          <Button label="Try again" icon="refresh" onPress={() => void query.refetch()} />
        </GentleError>
      </SheetFrame>
    );
  }
  if (!recipe || recipe.status === 'processing') return <CookingLoader written={recipe?.written} />;
  if (recipe.status === 'ready') {
    return recipe.written ? (
      <Redirect href={{ pathname: '/recipe-edit', params: { id, check: '1' } }} />
    ) : (
      <Redirect href={{ pathname: '/recipe/[id]', params: { id } }} />
    );
  }
  return <FailedRecipe recipe={recipe} onRewrite={onRewrite} />;
}

function FailedRecipe({ recipe, onRewrite }: { recipe: Recipe; onRewrite?: () => void }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [uploading, setUploading] = useState(false);
  const remove = useDeleteAndClose(recipe);

  const show = (updated: Recipe) => {
    queryClient.setQueryData(getGetRecipeQueryKey(updated.id), updated);
    void queryClient.invalidateQueries({ queryKey: RECIPES_KEY });
  };
  const retry = useRetryRecipe({ mutation: { onSuccess: show } });

  const uploadVideo = async () => {
    try {
      const video = await pickVideo();
      if (!video) return;
      setUploading(true);
      track('recipe_import_started', { source: 'retry_upload' });
      show(await retryWithVideo(recipe.id, video));
    } catch (e) {
      showAlert('The video didn’t upload', describeError(e));
    } finally {
      setUploading(false);
    }
  };

  const tryAgain = () => {
    track('recipe_import_started', { source: 'retry' });
    retry.mutate(
      { id: recipe.id },
      { onError: (e) => showAlert('That didn’t go through', `${describeError(e)} Give it another try in a moment.`) },
    );
  };

  if (recipe.written) {
    const { title, body } = WRITTEN_FAILURE_COPY[recipe.failure ?? 'error'];
    const rewrite = () =>
      onRewrite ? onRewrite() : router.replace({ pathname: '/write-recipe', params: { id: recipe.id } });
    return (
      <SheetFrame title="New recipe">
        <GentleError title={title} body={body}>
          <Button label="Go back to what I wrote" icon="edit" onPress={rewrite} disabled={remove.pending} />
          <Button label="Delete it" icon="trash" variant="ghost" onPress={remove.confirm} disabled={remove.pending} />
        </GentleError>
      </SheetFrame>
    );
  }

  const copy = FAILURE_COPY[recipe.failure ?? 'error'];
  const busy = uploading || retry.isPending || remove.pending;
  return (
    <SheetFrame title="Import paused">
      <GentleError title={copy.title} body={copy.body}>
        {copy.upload ? (
          <Button label="Upload the video" icon="video" onPress={() => void uploadVideo()} loading={uploading} disabled={busy} />
        ) : null}
        <Button
          label="Try again"
          icon="refresh"
          variant={copy.upload ? 'secondary' : 'primary'}
          onPress={tryAgain}
          loading={retry.isPending}
          disabled={busy}
        />
        <Button label="Remove this import" icon="trash" variant="ghost" onPress={remove.confirm} disabled={busy} />
      </GentleError>
      <SourceLink recipe={recipe} />
    </SheetFrame>
  );
}
