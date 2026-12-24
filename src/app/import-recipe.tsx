import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { describeError } from '@/api/client';
import { getGetRecipeQueryKey, useImportRecipe } from '@/api/generated/endpoints';
import type { Recipe } from '@/api/generated/model';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { showAlert } from '@/components/dialog';
import { SheetFrame } from '@/components/sheet-frame';
import { TextField } from '@/components/text-field';
import { spacing } from '@/constants/theme';
import { track } from '@/lib/analytics';
import { RECIPES_KEY } from '@/lib/query-client';
import { findReelUrl, importFromVideo, pickVideo } from '@/lib/recipes';

/**
 * Import a recipe from an Instagram reel: paste its link, share it here from Instagram
 * (?shared=<shared text>, see useRecipeShares), or upload the video. The server does the
 * work in the background, so this only starts the import and opens the recipe.
 */
export default function ImportRecipeScreen() {
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  // Text shared from Instagram ("Check out this reel … https://…") arrives as ?shared=.
  const [link, setLink] = useState(() => (shared ? (findReelUrl(shared) ?? shared.trim()) : ''));
  const [touched, setTouched] = useState(!!shared);
  const [uploading, setUploading] = useState(false);
  const importLink = useImportRecipe();
  const fromShare = !!shared;

  const url = findReelUrl(link);
  const linkError = touched && link.trim() && !url ? 'Paste a link to an Instagram reel or post' : undefined;

  const open = (recipe: Recipe) => {
    queryClient.setQueryData(getGetRecipeQueryKey(recipe.id), recipe);
    void queryClient.invalidateQueries({ queryKey: RECIPES_KEY });
    router.replace({ pathname: '/recipe/[id]', params: { id: recipe.id } });
  };

  const submit = () => {
    setTouched(true);
    if (!url) return;
    track('recipe_import_started', { source: fromShare ? 'share' : 'link' });
    importLink.mutate({ data: { url } }, { onSuccess: open });
  };

  const upload = async () => {
    try {
      const video = await pickVideo();
      if (!video) return;
      setUploading(true);
      track('recipe_import_started', { source: 'upload' });
      open(await importFromVideo(video));
    } catch (e) {
      showAlert('Couldn’t upload the video', describeError(e));
    } finally {
      setUploading(false);
    }
  };

  const busy = importLink.isPending || uploading;

  return (
    <SheetFrame
      title="Import a recipe"
      footer={
        <>
          {importLink.error ? (
            <AppText variant="caption" color="danger" accessibilityLiveRegion="polite">
              {describeError(importLink.error)}
            </AppText>
          ) : null}
          <Button label="Get the recipe" icon="recipe" onPress={submit} loading={importLink.isPending} disabled={busy} />
        </>
      }>
      <AppText variant="body" color="textSecondary">
        Share a reel to potatoes from Instagram, or paste its link. We’ll pull out the ingredients, steps and
        nutrition. It takes about a minute.
      </AppText>

      <TextField
        label="Reel link"
        value={link}
        onChangeText={setLink}
        onBlur={() => setTouched(true)}
        onSubmitEditing={submit}
        error={linkError || undefined}
        placeholder="https://www.instagram.com/reel/…"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        returnKeyType="go"
        editable={!busy}
      />

      <View style={styles.divider}>
        <AppText variant="label" color="textSecondary">
          Or upload the video
        </AppText>
        <AppText variant="caption" color="textSecondary">
          If Instagram won’t let us fetch a reel, save it to your phone and upload it. Up to 5 minutes and 100 MB.
        </AppText>
        <View style={styles.row}>
          <Button
            label="Choose a video"
            icon="video"
            variant="secondary"
            compact
            onPress={() => void upload()}
            loading={uploading}
            disabled={busy}
          />
        </View>
      </View>
    </SheetFrame>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
  },
  divider: {
    gap: spacing.xs,
  },
});
