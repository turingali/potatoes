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
import { RECIPES_KEY } from '@/lib/query-client';
import { FAILURE_COPY, pickVideo, retryWithVideo } from '@/lib/recipes';

import { SourceLink } from './source-link';
import { useDeleteAndClose } from './use-recipe-actions';

/** Still importing, or the import failed. */
export function PendingRecipe({ id }: { id: string }) {
  const queryClient = useQueryClient();
  const query = useGetRecipe(id, {
    query: {
      staleTime: 0,
      refetchInterval: (q) => (q.state.data?.status === 'processing' ? 3000 : false),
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
  if (!recipe || recipe.status === 'processing') return <CookingLoader />;
  if (recipe.status === 'ready') return <Redirect href={{ pathname: '/recipe/[id]', params: { id } }} />;
  return <FailedRecipe recipe={recipe} />;
}

function FailedRecipe({ recipe }: { recipe: Recipe }) {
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
        <Button label="Remove this import" icon="trash" variant="danger" onPress={remove.confirm} disabled={busy} />
      </GentleError>
      <SourceLink recipe={recipe} />
    </SheetFrame>
  );
}
