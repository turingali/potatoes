import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { describeError } from '@/api/client';
import {
  getGetRecipeQueryKey,
  importRecipe,
  rewriteRecipe,
  useGetRecipe,
  writeRecipe,
} from '@/api/generated/endpoints';
import type { Recipe } from '@/api/generated/model';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { CookingLoader } from '@/components/cooking-loader';
import { PendingRecipe } from '@/components/recipe/pending-recipe';
import { SheetFrame } from '@/components/sheet-frame';
import { ErrorSheet, LoadingSheet } from '@/components/sheet-states';
import { TextField } from '@/components/text-field';
import { spacing } from '@/constants/theme';
import { track } from '@/lib/analytics';
import { RECIPES_KEY } from '@/lib/query-client';
import { importErrorCopy, importFromVideo, isOnlyLink, pickVideo, sharedReel } from '@/lib/recipes';
import { useConfirmDiscard } from '@/lib/unsaved-changes';

/** One place to add a recipe. ?id= goes back to one that couldn't be read, with its words. */
export default function WriteRecipeScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const unread = useGetRecipe(id ?? '', { query: { enabled: !!id } });
  if (id && unread.isPending) return <LoadingSheet title="New recipe" />;
  if (id && !unread.data) {
    return <ErrorSheet title="New recipe" message={describeError(unread.error)} retry={unread.refetch} />;
  }
  return <Writer key={id} unread={id ? unread.data : undefined} />;
}

/**
 * An empty page for the recipe in your own words, typed or pasted. It becomes a recipe to check.
 * A reel's link works here too, and so does a video from the phone.
 */
function Writer({ unread }: { unread?: Recipe }) {
  const queryClient = useQueryClient();
  const [text, setText] = useState(unread?.text ?? '');
  const [written, setWritten] = useState(unread);
  const [cookingId, setCookingId] = useState<string | null>(null);
  const [busy, setBusy] = useState<'text' | 'video' | null>(null);
  const [error, setError] = useState<string | null>(null);
  useConfirmDiscard(text, busy !== null || cookingId !== null);

  const start = async (kind: 'text' | 'video', make: () => Promise<Recipe | null>, explain: (e: unknown) => string) => {
    setBusy(kind);
    setError(null);
    try {
      const recipe = await make();
      if (!recipe) return;
      queryClient.setQueryData(getGetRecipeQueryKey(recipe.id), recipe);
      void queryClient.invalidateQueries({ queryKey: RECIPES_KEY });
      if (recipe.written) setWritten(recipe);
      setCookingId(recipe.id);
    } catch (e) {
      setError(explain(e));
    } finally {
      setBusy(null);
    }
  };

  const submit = () => {
    const reel = sharedReel(text);
    if (reel) {
      track('recipe_import_started', { source: 'link' });
      void start('text', () => importRecipe({ url: reel }), (e) => importErrorCopy(e).body);
    } else if (isOnlyLink(text)) {
      setError('We can only open Instagram links for now. Copy the recipe from the page and paste it here.');
    } else {
      track('recipe_import_started', { source: 'text' });
      void start(
        'text',
        () => (written ? rewriteRecipe(written.id, { text }) : writeRecipe({ text })),
        describeError,
      );
    }
  };

  const upload = () =>
    start(
      'video',
      async () => {
        const video = await pickVideo();
        if (!video) return null;
        track('recipe_import_started', { source: 'upload' });
        return importFromVideo(video);
      },
      (e) => importErrorCopy(e).body,
    );

  if (cookingId) {
    return <PendingRecipe id={cookingId} onRewrite={() => setCookingId(null)} />;
  }
  if (busy === 'video') return <CookingLoader starting="Uploading your video" />;

  return (
    <SheetFrame
      title="New recipe"
      footer={
        <>
          {error ? (
            <AppText variant="caption" color="danger" accessibilityLiveRegion="polite">
              {error}
            </AppText>
          ) : null}
          <Button
            label="Turn it into a recipe"
            icon="recipe"
            onPress={submit}
            loading={busy === 'text'}
            disabled={!text.trim()}
          />
        </>
      }>
      <TextField
        label="Write it like you’d tell a friend. Rough is fine."
        value={text}
        onChangeText={(t) => {
          setText(t);
          setError(null);
        }}
        placeholder={'2 cups rice, a handful of peas. Fry jeera in ghee, add everything, 2 whistles. Feeds 3.'}
        autoCapitalize="sentences"
        multiline
        tall
        maxLength={10000}
      />
      <View style={styles.other}>
        <AppText variant="caption" color="textSecondary">
          You can also paste a message, or a link to an Instagram reel.
        </AppText>
        <View style={styles.row}>
          <Button label="Use a video" icon="video" variant="secondary" compact onPress={() => void upload()} disabled={busy !== null} />
        </View>
      </View>
    </SheetFrame>
  );
}

const styles = StyleSheet.create({
  other: {
    gap: spacing.sm,
  },
  row: {
    flexDirection: 'row',
  },
});
