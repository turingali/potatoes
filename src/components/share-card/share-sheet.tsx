import { useRef, useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import { Pressable, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { SheetFrame } from '@/components/sheet-frame';
import { border, radius, spacing } from '@/constants/theme';
import { canSaveToGallery, canShareTo, PLACES, SHARE_PLACES } from '@/lib/share-to';
import { ThemeContext, themedStyles } from '@/lib/theme';

import { CardPreview } from './card-preview';
import { CARD, PhotoResult, POST_CARD } from './cards';
import { useSendPicture, type SharedWith } from './use-send-picture';

export const SHARE_TITLE = 'Share it';

/** One picture to share. */
export type ShareCard<K extends string = string> = {
  key: K;
  label: string;
  /** Draws it the size of CARD, or of POST_CARD for a post on X. Its outer view takes the ref. */
  draw: (ref: Ref<ComponentRef<typeof View>>, post: boolean) => ReactNode;
  /** Every photo on it, which has to load before it's shared. Null for one still being made. */
  photos: (post: boolean) => (string | null)[];
};

type Props<K extends string> = {
  /** What's shared, in words. */
  name: string;
  cards: ShareCard<K>[];
  /** Something outside the sheet went wrong. */
  problem?: string | null;
  /** Before photos that didn't load are tried again. */
  onRetry?: () => void;
  onShared: (card: ShareCard<K>, to: SharedWith) => void;
};

/** The one sheet for sharing anything as a picture: tap a card, then where it goes. */
export function ShareSheet<K extends string>({ name, cards, problem, onRetry, onShared }: Props<K>) {
  const styles = useStyles();
  const { send, sending, saved, failure, clear } = useSendPicture(name);
  const [picked, setPicked] = useState(cards[0].key);
  /** Whether each photo was drawn, by "card photo". */
  const [photos, setPhotos] = useState<ReadonlyMap<string, boolean>>(new Map());
  /** Raised to load the photos again. */
  const [attempt, setAttempt] = useState(0);
  const drawn = useRef<Record<string, ComponentRef<typeof View> | null>>({});

  const card = cards.find((c) => c.key === picked) ?? cards[0];
  const keyOf = (c: ShareCard<K>, post: boolean) => (post ? `${c.key} post` : c.key);
  const results = (canShareTo ? [false, true] : [false]).flatMap((post) =>
    card.photos(post).map((uri) => (uri ? photos.get(`${keyOf(card, post)} ${uri}`) : undefined)),
  );
  const failed = results.includes(false);
  const ready = results.every((ok) => ok);
  const message = failure ?? problem ?? (failed ? 'A photo didn’t load. Check your internet and try again.' : null);

  const share = async (to: SharedWith) => {
    const post = to === 'x';
    const view = drawn.current[keyOf(card, post)];
    if (view && (await send(view, post ? POST_CARD : CARD, to))) onShared(card, to);
  };

  const drawing = (c: ShareCard<K>, post: boolean) => {
    const key = keyOf(c, post);
    return (
      <PhotoResult key={attempt} value={(uri, ok) => setPhotos((prev) => new Map(prev).set(`${key} ${uri}`, ok))}>
        <Drawing
          draw={(ref) => c.draw(ref, post)}
          onView={(view) => {
            drawn.current[key] = view;
          }}
        />
      </PhotoResult>
    );
  };

  const button = (to: SharedWith, label: string, primary = false) => (
    <View key={to} style={styles.flex}>
      <Button
        label={label}
        variant={primary ? 'primary' : 'secondary'}
        onPress={() => void share(to)}
        loading={sending === to || (primary && !ready)}
        disabled={sending !== null || !ready}
      />
    </View>
  );

  return (
    <SheetFrame title={SHARE_TITLE}>
      <View style={styles.cards}>
        {cards.map((c) => (
          <Pressable
            key={c.key}
            onPress={() => {
              clear();
              setPicked(c.key);
            }}
            disabled={cards.length === 1 || sending !== null}
            accessibilityRole={cards.length > 1 ? 'radio' : 'image'}
            accessibilityLabel={`Picture: ${c.label}`}
            accessibilityState={cards.length > 1 ? { checked: c.key === card.key } : undefined}
            style={[styles.frame, cards.length > 1 && c.key === card.key && styles.picked]}>
            <CardPreview>{drawing(c, false)}</CardPreview>
          </Pressable>
        ))}
      </View>

      {canShareTo ? (
        <View style={styles.outOfSight} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {cards.map((c) => (
            <ThemeContext key={c.key} value="day">
              {drawing(c, true)}
            </ThemeContext>
          ))}
        </View>
      ) : null}

      <View style={styles.actions}>
        {message ? (
          <AppText variant="caption" color="danger" style={styles.center} accessibilityLiveRegion="polite">
            {message}
          </AppText>
        ) : null}
        {failed || problem ? (
          <Button
            label="Try again"
            icon="refresh"
            onPress={() => {
              clear();
              setPhotos(new Map());
              setAttempt(attempt + 1);
              onRetry?.();
            }}
          />
        ) : (
          <>
            <View style={styles.row}>
              {canShareTo ? PLACES.map((to) => button(to, SHARE_PLACES[to].label, true)) : button('other', 'Share', true)}
            </View>
            {canShareTo || canSaveToGallery ? (
              <View style={styles.row}>
                {canSaveToGallery ? button('gallery', saved ? 'Saved' : 'Save to gallery') : null}
                {canShareTo ? button('other', 'More apps') : null}
              </View>
            ) : null}
          </>
        )}
      </View>
    </SheetFrame>
  );
}

/** A card, and the view of it that a picture is taken of. */
function Drawing({ draw, onView }: { draw: (ref: Ref<ComponentRef<typeof View>>) => ReactNode; onView: (view: ComponentRef<typeof View> | null) => void }) {
  return draw(onView);
}

const useStyles = themedStyles((colors) => ({
  flex: {
    flex: 1,
  },
  cards: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.md,
  },
  frame: {
    padding: spacing.xs,
    borderWidth: border.picked,
    borderColor: 'transparent',
    borderRadius: radius.xl,
  },
  picked: {
    borderColor: colors.accent,
  },
  outOfSight: {
    position: 'absolute',
    top: 0,
    left: -CARD.width * 4,
  },
  actions: {
    gap: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  center: {
    textAlign: 'center',
  },
}));
