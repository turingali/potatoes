import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, Share, View } from 'react-native';

import { describeError } from '@/api/client';
import { getGetRecipeQueryKey, useGetRecipe, useShareRecipe } from '@/api/generated/endpoints';
import type { Recipe } from '@/api/generated/model';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { showAlert } from '@/components/dialog';
import { Icon } from '@/components/icon';
import { photoSource } from '@/components/meal-photo';
import { SheetFrame } from '@/components/sheet-frame';
import { ErrorSheet, LoadingSheet } from '@/components/sheet-states';
import { card, faded, radius, size, spacing } from '@/constants/theme';
import { track } from '@/lib/analytics';
import { copyText } from '@/lib/copy-text';
import { useSession } from '@/lib/session';
import { themedStyles } from '@/lib/theme';

const TITLE = 'Share it';
/** How long the button says the link was copied. */
const COPIED_MS = 3_000;

type Way = 'whatsapp' | 'copy' | 'other';

/** Send a recipe you wrote, as a web page that opens without the app. ?id= */
export default function ShareRecipeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useGetRecipe(id);
  if (query.isPending) return <LoadingSheet title={TITLE} />;
  // A failed refresh keeps what's already here.
  if (!query.data) return <ErrorSheet title={TITLE} message={describeError(query.error)} retry={query.refetch} />;
  return <ShareRecipe recipe={query.data} />;
}

function ShareRecipe({ recipe }: { recipe: Recipe }) {
  const styles = useStyles();
  const queryClient = useQueryClient();
  const { state } = useSession();
  const cookName = state.status === 'signedIn' ? state.user.username : null;
  const [sending, setSending] = useState<Way | null>(null);
  const [copied, setCopied] = useState(false);
  const share = useShareRecipe({
    mutation: {
      onSuccess: (saved) => queryClient.setQueryData(getGetRecipeQueryKey(saved.id), saved),
      onError: (e) => showAlert('That didn’t go through', describeError(e)),
    },
  });
  const link = recipe.shareUrl;
  const busy = sending !== null || share.isPending;
  const cover = recipe.cover ?? recipe.images[0];
  const count = recipe.ingredients.length;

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
      if (way === 'whatsapp') {
        await Linking.openURL(`https://wa.me/?text=${encodeURIComponent(message)}`);
      } else if (way === 'copy' && (await copyText(url))) {
        setCopied(true);
      } else {
        await Share.share({ message });
      }
    } catch {
      showAlert(
        way === 'whatsapp' ? 'Couldn’t open WhatsApp' : 'Couldn’t share the link',
        way === 'whatsapp' ? 'Try “Copy link” or “More apps” instead.' : 'Try again.',
      );
    } finally {
      setSending(null);
    }
  };

  const stop = () => {
    setCopied(false);
    turn(false).catch(() => {});
  };

  return (
    <SheetFrame title={TITLE}>
      <Pressable
        onPress={() => link && void Linking.openURL(link)}
        disabled={!link}
        accessibilityRole={link ? 'link' : undefined}
        accessibilityHint={link ? 'Opens the page people will see' : undefined}
        style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
        {cover ? (
          <Image
            source={photoSource(cover)}
            style={styles.photo}
            contentFit="cover"
            accessibilityIgnoresInvertColors
            accessible={false}
          />
        ) : null}
        <View style={styles.flex}>
          <AppText variant="row" numberOfLines={2}>
            {recipe.title}
          </AppText>
          <AppText variant="caption" color="textSecondary">
            {`${count} ${count === 1 ? 'ingredient' : 'ingredients'}${cookName ? ` · by @${cookName}` : ''}`}
          </AppText>
        </View>
        {link ? <Icon name="openExternal" color="textSecondary" /> : null}
      </Pressable>

      <View style={styles.actions}>
        <Button
          label="Send on WhatsApp"
          icon="share"
          onPress={() => void send('whatsapp')}
          loading={sending === 'whatsapp'}
          disabled={busy}
        />
        <View style={styles.row}>
          <View style={styles.flex}>
            <Button
              label={copied ? 'Copied' : 'Copy link'}
              icon={copied ? 'check' : 'link'}
              variant="secondary"
              onPress={() => void send('copy')}
              loading={sending === 'copy'}
              disabled={busy}
            />
          </View>
          <View style={styles.flex}>
            <Button
              label="More apps"
              icon="share"
              variant="secondary"
              onPress={() => void send('other')}
              loading={sending === 'other'}
              disabled={busy}
            />
          </View>
        </View>
        <View style={styles.privacy}>
          <AppText variant="caption" color="textSecondary" style={styles.words}>
            {link ? 'Anyone with the link can see it.' : 'Only you can see it until you send it.'}
          </AppText>
          {link ? <Button compact label="Stop sharing" variant="ghost" onPress={stop} disabled={busy} /> : null}
        </View>
      </View>
    </SheetFrame>
  );
}

const useStyles = themedStyles((colors) => ({
  flex: {
    flex: 1,
  },
  card: {
    ...card(colors),
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
  },
  pressed: {
    opacity: faded.pressed,
  },
  photo: {
    width: size.row,
    height: size.row,
    borderRadius: radius.md,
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
