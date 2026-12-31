import { useQueryClient } from '@tanstack/react-query';
import { useIsFocused, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { BackHandler, Keyboard } from 'react-native';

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
import { showAlert } from '@/components/dialog';
import { PendingRecipe } from '@/components/recipe/pending-recipe';
import { RecipeSources, type RecipeSource } from '@/components/recipe/recipe-sources';
import { SheetFrame } from '@/components/sheet-frame';
import { ErrorSheet, LoadingSheet } from '@/components/sheet-states';
import { TextField } from '@/components/text-field';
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
  const focused = useIsFocused();
  const [text, setText] = useState(unread?.text ?? '');
  const [written, setWritten] = useState(unread);
  const [source, setSource] = useState<'text' | 'link' | null>(unread ? 'text' : null);
  const [cookingId, setCookingId] = useState<string | null>(null);
  const [busy, setBusy] = useState<'text' | 'video' | null>(null);
  const [error, setError] = useState<string | null>(null);
  useConfirmDiscard(text, busy !== null || cookingId !== null);

  const changeSource = useCallback(() => {
    Keyboard.dismiss();
    const reset = () => {
      setSource(null);
      setText('');
      setError(null);
    };
    if (!text.trim()) return reset();
    showAlert('Discard what you typed?', 'It isn’t saved yet.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: reset },
    ]);
  }, [text]);

  useEffect(() => {
    if (!focused || !source || written || cookingId || busy) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      changeSource();
      return true;
    });
    return () => subscription.remove();
  }, [focused, source, written, cookingId, busy, changeSource]);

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
    if (busy || !text.trim()) return;
    Keyboard.dismiss();
    const reel = sharedReel(text);
    if (reel) {
      track('recipe_import_started', { source: 'link' });
      void start('text', () => importRecipe({ url: reel }), (e) => importErrorCopy(e).body);
    } else if (source === 'link') {
      setError('Paste an Instagram Reel link, or change the source to write a recipe.');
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

  const pickSource = (choice: RecipeSource) => {
    if (busy) return;
    setError(null);
    if (choice !== 'video') {
      setSource(choice);
      return;
    }
    void start(
      'video',
      async () => {
        const video = await pickVideo();
        if (!video) return null;
        track('recipe_import_started', { source: 'upload' });
        return importFromVideo(video);
      },
      (e) => importErrorCopy(e).body,
    );
  };

  if (cookingId) {
    return <PendingRecipe id={cookingId} onRewrite={() => setCookingId(null)} />;
  }
  if (busy === 'video') return <CookingLoader starting="Uploading your video" />;
  if (!source) return <RecipeSources onPick={pickSource} error={error} />;

  const link = source === 'link';
  return (
    <SheetFrame
      title={link ? 'Instagram Reel' : 'New recipe'}
      footer={
        <>
          {error ? (
            <AppText variant="caption" color="danger" accessibilityLiveRegion="polite">
              {error}
            </AppText>
          ) : null}
          <Button
            label={link ? 'Import Reel' : 'Preview recipe'}
            icon="recipe"
            onPress={submit}
            loading={busy === 'text'}
            disabled={!text.trim()}
          />
        </>
      }>
      <TextField
        label={link ? 'Paste the Reel link' : 'Write it like you’d tell a friend. Rough is fine.'}
        autoFocus={!written}
        editable={!busy}
        value={text}
        onChangeText={(t) => {
          setText(t);
          setError(null);
        }}
        placeholder={link ? 'https://www.instagram.com/reel/…' : '2 cups rice, a handful of peas. Fry jeera in ghee, add everything, 2 whistles. Feeds 3.'}
        autoCapitalize={link ? 'none' : 'sentences'}
        autoCorrect={!link}
        keyboardType={link ? 'url' : 'default'}
        multiline={!link}
        tall={!link}
        maxLength={10000}
      />
      {!written ? (
        <Button label="Change source" variant="ghost" compact icon="chevronLeft" onPress={changeSource} disabled={!!busy} />
      ) : null}
    </SheetFrame>
  );
}
