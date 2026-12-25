import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { describeError } from '@/api/client';
import { getGetRecipeQueryKey, useRetryRecipe } from '@/api/generated/endpoints';
import type { Recipe } from '@/api/generated/model';
import { Button } from '@/components/button';
import { CookingLoader } from '@/components/cooking-loader';
import { showAlert } from '@/components/dialog';
import { GentleError } from '@/components/gentle-error';
import { colors, spacing } from '@/constants/theme';
import { track } from '@/lib/analytics';
import { FAILURE_COPY, pickVideo, retryWithVideo } from '@/lib/recipes';

import { SourceLink } from './source-link';
import { useDeleteAndClose } from './use-recipe-actions';

/** Still importing, or the import failed. */
export function PendingRecipe({ recipe }: { recipe: Recipe }) {
  const queryClient = useQueryClient();
  const retry = useRetryRecipe();
  const [uploading, setUploading] = useState(false);
  const remove = useDeleteAndClose(recipe);

  const show = (updated: Recipe) => queryClient.setQueryData(getGetRecipeQueryKey(updated.id), updated);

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
      { onSuccess: show, onError: (e) => showAlert('That didn’t go through', `${describeError(e)} Give it another try in a moment.`) },
    );
  };

  if (recipe.status === 'processing') {
    return (
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <CookingLoader />
        <SourceLink recipe={recipe} />
      </ScrollView>
    );
  }

  const copy = FAILURE_COPY[recipe.failure ?? 'error'];
  const busy = uploading || retry.isPending || remove.pending;
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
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
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.xl,
  },
});
