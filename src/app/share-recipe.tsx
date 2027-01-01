import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, Share, View } from 'react-native';

import { describeError } from '@/api/client';
import { getGetRecipeQueryKey, useGetRecipe, useShareRecipe } from '@/api/generated/endpoints';
import type { Recipe } from '@/api/generated/model';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { showAlert } from '@/components/dialog';
import { CardPreview } from '@/components/share-card/card-preview';
import { PrintCard } from '@/components/share-card/cards';
import { SHARE_TITLE } from '@/components/share-card/share-sheet';
import { SheetFrame } from '@/components/sheet-frame';
import { ErrorSheet, LoadingSheet } from '@/components/sheet-states';
import { border, faded, size, spacing } from '@/constants/theme';
import { track } from '@/lib/analytics';
import { copyText } from '@/lib/copy-text';
import { dishFromRecipe } from '@/lib/share-dish';
import { themedStyles } from '@/lib/theme';

/** How long the button says the link was copied. */
const COPIED_MS = 3_000;

type Way = 'copy' | 'other';

/** Send a recipe you wrote, as a web page that opens without the app. ?id= */
export default function ShareRecipeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useGetRecipe(id);
  if (query.isPending) return <LoadingSheet title={SHARE_TITLE} />;
  // A failed refresh keeps what's already here.
  if (!query.data) return <ErrorSheet title={SHARE_TITLE} message={describeError(query.error)} retry={query.refetch} />;
  return <ShareRecipe recipe={query.data} />;
}

function ShareRecipe({ recipe }: { recipe: Recipe }) {
  const styles = useStyles();
  const queryClient = useQueryClient();
  const [sending, setSending] = useState<Way | null>(null);
  const [copied, setCopied] = useState(false);
  const share = useShareRecipe({
    mutation: {
      onSuccess: (saved) => queryClient.setQueryData(getGetRecipeQueryKey(saved.id), saved),
      onError: (e) => showAlert('That didn’t go through', describeError(e)),
    },
  });
  const link = recipe.shareUrl;
  const dish = dishFromRecipe(recipe);
  const busy = sending !== null || share.isPending;

  const closed = useRef(false);
  useEffect(() => {
    closed.current = false;
    return () => {
      closed.current = true;
    };
  }, []);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  const turn = async (shared: boolean) => {
    track('recipe_shared', { on: shared });
    return (await share.mutateAsync({ id: recipe.id, data: { shared } })).shareUrl;
  };

  /** Sending it is what turns the link on. */
  const send = async (way: Way) => {
    setSending(way);
    setCopied(false);
    try {
      const url = link ?? (await turn(true).catch(() => null));
      if (!url) return;
      // Closing the sheet before the link was ready takes the whole thing back.
      if (closed.current) {
        if (!link) await turn(false).catch(() => {});
        return;
      }
      const message = `${recipe.title}\n${url}`;
      track('recipe_sent', { to: way });
      if (way === 'copy' && (await copyText(url))) {
        setCopied(true);
      } else {
        await Share.share({ message });
      }
    } catch {
      showAlert('Couldn’t share the link', 'Try again.');
    } finally {
      setSending(null);
    }
  };

  const stop = () => {
    setCopied(false);
    turn(false).catch(() => {});
  };

  return (
    <SheetFrame title={SHARE_TITLE}>
      <Pressable
        onPress={() => link && void Linking.openURL(link)}
        disabled={!link}
        accessibilityRole={link ? 'link' : 'image'}
        accessibilityLabel={recipe.title}
        accessibilityHint={link ? 'Opens the page people will see' : undefined}
        style={({ pressed }) => [styles.preview, pressed && styles.pressed]}>
        <CardPreview>
          <PrintCard ref={null} dish={dish} numbers={dish.numbers} />
        </CardPreview>
      </Pressable>

      <View style={styles.actions}>
        <View style={styles.row}>
          <View style={styles.flex}>
            <Button
              label={copied ? 'Copied' : 'Copy link'}
              onPress={() => void send('copy')}
              loading={sending === 'copy'}
              disabled={busy}
            />
          </View>
          <View style={styles.flex}>
            <Button label="More apps" onPress={() => void send('other')} loading={sending === 'other'} disabled={busy} />
          </View>
        </View>
        <View style={styles.privacy}>
          <AppText variant="caption" color="textSecondary" style={styles.words}>
            {link ? 'Anyone with the link can see it.' : 'Sends a link. Only you can see it until then.'}
          </AppText>
          {link ? <Button compact label="Stop sharing" variant="ghost" onPress={stop} disabled={busy} /> : null}
        </View>
      </View>
    </SheetFrame>
  );
}

const useStyles = themedStyles(() => ({
  flex: {
    flex: 1,
  },
  // As far in as the pictures on the other share sheets, which leave room for a border.
  preview: {
    alignSelf: 'center',
    padding: spacing.xs + border.picked,
  },
  pressed: {
    opacity: faded.pressed,
  },
  actions: {
    gap: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  privacy: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: size.compact,
  },
  words: {
    flexShrink: 1,
    textAlign: 'center',
  },
}));
