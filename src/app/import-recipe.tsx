import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { withScreenTheme } from '@/components/screen-theme';
import { getGetRecipeQueryKey, useImportRecipe } from '@/api/generated/endpoints';
import type { Recipe } from '@/api/generated/model';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { CookingLoader } from '@/components/cooking-loader';
import { GentleError } from '@/components/gentle-error';
import { PendingRecipe } from '@/components/recipe/pending-recipe';
import { SheetFrame } from '@/components/sheet-frame';
import { TextField } from '@/components/text-field';
import { spacing } from '@/constants/theme';
import { track } from '@/lib/analytics';
import { RECIPES_KEY } from '@/lib/query-client';
import { findReelUrl, importErrorCopy, importFromVideo, pickVideo } from '@/lib/recipes';

/**
 * Import a recipe from an Instagram reel: paste its link, share it here from Instagram
 * (?shared=<shared text>, see useRecipeShares), or upload the video. A shared reel starts
 * right away, with no extra tap.
 */
function ImportRecipeScreen() {
  const { shared, id } = useLocalSearchParams<{ shared?: string; id?: string }>();
  const [recipeId, setRecipeId] = useState(id);
  const queryClient = useQueryClient();
  // Text shared from Instagram ("Check out this reel … https://…") arrives as ?shared=.
  const [link, setLink] = useState(() => (shared ? (findReelUrl(shared) ?? shared.trim()) : ''));
  const [touched, setTouched] = useState(!!shared);
  const [uploading, setUploading] = useState(false);
  const fromShare = !!shared;

  const url = findReelUrl(link);
  const linkError = touched && link.trim() && !url ? 'Paste a link to an Instagram reel or post' : undefined;

  const started = (recipe: Recipe) => {
    queryClient.setQueryData(getGetRecipeQueryKey(recipe.id), recipe);
    void queryClient.invalidateQueries({ queryKey: RECIPES_KEY });
    setRecipeId(recipe.id);
  };
  const importLink = useImportRecipe({ mutation: { onSuccess: started } });
  const [uploadError, setUploadError] = useState<ReturnType<typeof importErrorCopy> | null>(null);

  const start = (reelUrl: string) => {
    track('recipe_import_started', { source: fromShare ? 'share' : 'link' });
    setUploadError(null);
    importLink.mutate({ data: { url: reelUrl } });
  };

  const submit = () => {
    setTouched(true);
    if (url) start(url);
  };

  // A reel shared from Instagram starts cooking straight away.
  const autoStarted = useRef(false);
  const sharedUrl = shared ? findReelUrl(shared) : null;
  useEffect(() => {
    if (id || !sharedUrl || autoStarted.current) return;
    autoStarted.current = true;
    start(sharedUrl);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, for the shared link only
  }, [id, sharedUrl]);

  const upload = async () => {
    try {
      const video = await pickVideo();
      if (!video) return;
      importLink.reset();
      setUploadError(null);
      setUploading(true);
      track('recipe_import_started', { source: 'upload' });
      started(await importFromVideo(video));
    } catch (e) {
      setUploadError(importErrorCopy(e));
    } finally {
      setUploading(false);
    }
  };

  const errorCopy = importLink.error ? importErrorCopy(importLink.error) : uploadError;

  if (recipeId) return <PendingRecipe id={recipeId} />;
  if (importLink.isPending || uploading || (sharedUrl && !errorCopy)) {
    return <CookingLoader starting={uploading ? 'Uploading your video' : 'Getting your reel'} />;
  }

  return (
    <SheetFrame
      title="Import a recipe"
      footer={<Button label="Get the recipe" icon="recipe" onPress={submit} />}>
      {errorCopy ? <GentleError title={errorCopy.title} body={errorCopy.body} /> : null}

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
      />

      <View style={styles.divider}>
        <AppText variant="label" color="textSecondary">
          Or upload the video
        </AppText>
        <AppText variant="caption" color="textSecondary">
          If Instagram won’t let us fetch a reel, save it to your phone and upload it. Up to 5 minutes and 100 MB.
        </AppText>
        <View style={styles.row}>
          <Button label="Choose a video" icon="video" variant="secondary" compact onPress={() => void upload()} />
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

export default withScreenTheme(ImportRecipeScreen);
