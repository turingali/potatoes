import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, Share, View } from 'react-native';

import { describeError } from '@/api/client';
import { getGetRecipeQueryKey, useGetRecipe, useShareRecipe } from '@/api/generated/endpoints';
import type { Recipe } from '@/api/generated/model';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { showAlert } from '@/components/dialog';
import { DishShareSheet } from '@/components/share-card/dish-share-sheet';
import { SheetFrame } from '@/components/sheet-frame';
import { ErrorSheet, LoadingSheet } from '@/components/sheet-states';
import { SwitchRow } from '@/components/switch-row';
import { card, spacing } from '@/constants/theme';
import { track } from '@/lib/analytics';
import { useSession } from '@/lib/session';
import { dishFromRecipe } from '@/lib/share-dish';
import { themedStyles } from '@/lib/theme';

const TITLE = 'Share it';

/** Share a recipe you wrote: as a web page that opens without the app, or as a picture. ?id= */
export default function ShareRecipeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useGetRecipe(id);
  if (query.isPending) return <LoadingSheet title={TITLE} />;
  // A failed refresh keeps what's already here, and any picture being made from it.
  if (!query.data) return <ErrorSheet title={TITLE} message={describeError(query.error)} retry={query.refetch} />;
  return <ShareRecipe recipe={query.data} />;
}

function ShareRecipe({ recipe }: { recipe: Recipe }) {
  const styles = useStyles();
  const queryClient = useQueryClient();
  const { state } = useSession();
  const cookName = state.status === 'signedIn' ? state.user.username : null;
  const [picture, setPicture] = useState(false);
  const share = useShareRecipe({
    mutation: {
      onSuccess: (saved) => queryClient.setQueryData(getGetRecipeQueryKey(saved.id), saved),
      onError: (e) => showAlert('That didn’t go through', describeError(e)),
    },
  });
  const link = recipe.shareUrl;
  // Flips straight away, and flips back if it didn't go through.
  const on = share.isPending ? share.variables.data.shared : !!link;

  const turn = (shared: boolean) => {
    if (share.isPending) return;
    track('recipe_shared', { on: shared });
    share.mutate({ id: recipe.id, data: { shared } });
  };

  const message = `${recipe.title}\n${link}`;
  const sendOnWhatsApp = () => {
    track('recipe_sent', { to: 'whatsapp' });
    Linking.openURL(`https://wa.me/?text=${encodeURIComponent(message)}`).catch(() =>
      showAlert('Couldn’t open WhatsApp', 'Try “Copy link or share another way” instead.'),
    );
  };
  const sendElsewhere = () => {
    track('recipe_sent', { to: 'other' });
    Share.share({ message }).catch(() => {});
  };

  return (
    <SheetFrame title={TITLE}>
      <View style={styles.card}>
        <SwitchRow
          label="Anyone with the link can see it"
          description={on ? 'It shows your cook name, and opens without the app.' : 'Off. Only you can see this recipe.'}
          value={on}
          onChange={turn}
        />
      </View>
      <View style={styles.actions}>
        <Button label="Send on WhatsApp" icon="share" onPress={sendOnWhatsApp} disabled={!link || !on} />
        <Button
          label="Copy link or share another way"
          icon="link"
          variant="secondary"
          onPress={sendElsewhere}
          disabled={!link || !on}
        />
        <Button label="Share as a picture" icon="photo" variant="secondary" onPress={() => setPicture(true)} />
        {link && on ? (
          <Button label="See the page" icon="openExternal" variant="ghost" onPress={() => void Linking.openURL(link)} />
        ) : (
          <AppText variant="caption" color="textSecondary" style={styles.center}>
            {on ? 'Turning the link on…' : 'Turn the link on to send the recipe itself.'}
          </AppText>
        )}
      </View>
      <DishShareSheet dish={dishFromRecipe(recipe, cookName)} visible={picture} onClose={() => setPicture(false)} />
    </SheetFrame>
  );
}

const useStyles = themedStyles((colors) => ({
  card: {
    ...card(colors),
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  actions: {
    gap: spacing.sm,
  },
  center: {
    textAlign: 'center',
  },
}));
