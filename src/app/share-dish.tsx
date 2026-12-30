import { useLocalSearchParams } from 'expo-router';
import { useRef, useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';

import { describeError } from '@/api/client';
import type { TavernPost } from '@/api/generated/model';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { CARD, DayCard, PhotoResult, POST_CARD, PrintCard } from '@/components/share-card/cards';
import { useDayToShare } from '@/components/share-card/use-day-to-share';
import { useSendPicture, type SharedWith } from '@/components/share-card/use-send-picture';
import { SheetFrame } from '@/components/sheet-frame';
import { ErrorSheet, LoadingSheet } from '@/components/sheet-states';
import { border, radius, spacing } from '@/constants/theme';
import { track } from '@/lib/analytics';
import { usePendingPhoto } from '@/lib/photo-uploads';
import { dishFromPost, dishHandedOver, type ShareDish as Dish } from '@/lib/share-dish';
import { canSaveToGallery, canShareTo, PLACES, SHARE_PLACES } from '@/lib/share-to';
import { useBoardDish, type DishParams } from '@/lib/tavern';
import { ThemeContext, themedStyles } from '@/lib/theme';

const TITLE = 'Share it';
/** The most a card is shown at, for its real size. */
const SCALE = 0.4;
/** What the rest of the sheet needs, and how much more when the phone's text is twice as big. */
const REST = { height: 360, bigText: 180 };

type CardKey = 'print' | 'day';
type ShareCard = { key: CardKey; label: string; photos: string[]; draw: (ref: Ref<ComponentRef<typeof View>>, post: boolean) => ReactNode };

/** Send a dish as a picture. ?id= and its board for one on the Tavern; anything else is handed over. */
export default function ShareDishScreen() {
  const params = useLocalSearchParams<Partial<DishParams>>();
  const [handed] = useState(dishHandedOver);
  if (params.id) return <BoardDish {...params} id={params.id} />;
  return handed ? <ShareDish dish={handed} /> : <ErrorSheet title={TITLE} message="Go back and tap Share again." />;
}

function BoardDish(params: DishParams) {
  const { feed, post, looking } = useBoardDish(params);
  if (post) return <PostedDish post={post} />;
  if (feed.isPending || looking) return <LoadingSheet title={TITLE} />;
  return (
    <ErrorSheet
      title={TITLE}
      message={feed.isError ? describeError(feed.error) : 'This dish isn’t on the board.'}
      retry={feed.refetch}
    />
  );
}

function PostedDish({ post }: { post: TavernPost }) {
  return <ShareDish dish={dishFromPost(post, usePendingPhoto(post.id)?.photo)} />;
}

function ShareDish({ dish }: { dish: Dish }) {
  const styles = useStyles();
  const { height, fontScale } = useWindowDimensions();
  // The sheet can't scroll, so on a small phone the cards make room for the buttons.
  const scale = Math.min(SCALE, Math.max(0.2, (height - REST.height - (fontScale - 1) * REST.bigText) / CARD.height));
  const day = useDayToShare(dish.day);
  const { send, sending, saved, failure, clear } = useSendPicture(dish.name);
  const [picked, setPicked] = useState<CardKey>('print');
  /** Whether each photo was drawn, by "card photo". */
  const [photos, setPhotos] = useState<ReadonlyMap<string, boolean>>(new Map());
  /** Raised to load the photos again. */
  const [attempt, setAttempt] = useState(0);
  const drawn = useRef<Record<string, ComponentRef<typeof View> | null>>({});

  const cards: ShareCard[] = [
    {
      key: 'print',
      label: dish.name,
      photos: dish.photo ? [dish.photo.uri] : [],
      draw: (ref, post) => <PrintCard ref={ref} dish={dish} numbers={dish.numbers} post={post} />,
    },
  ];
  if (day) {
    cards.push({
      key: 'day',
      label: 'My day',
      photos: day.photos.map((p) => p.photo.uri),
      draw: (ref, post) => <DayCard ref={ref} day={day} showKcal post={post} />,
    });
  }
  const card = cards.find((c) => c.key === picked) ?? cards[0];
  const drawings = canShareTo ? [card.key, `${card.key} post`] : [card.key];
  const results = drawings.flatMap((key) => card.photos.map((uri) => photos.get(`${key} ${uri}`)));
  const failed = results.includes(false);
  const ready = results.every((ok) => ok);
  const message = failure ?? (failed ? 'A photo didn’t load. Check your internet and try again.' : null);

  const share = async (to: SharedWith) => {
    const post = to === 'x';
    const view = drawn.current[post ? `${card.key} post` : card.key];
    if (view && (await send(view, post ? POST_CARD : CARD, to))) {
      track('card_shared', { has_photo: card.photos.length > 0, card: card.key, from: dish.from, to });
    }
  };

  /** Pictures look the same whatever theme the phone is on. */
  const drawing = (c: ShareCard, post: boolean) => {
    const key = post ? `${c.key} post` : c.key;
    return (
      <ThemeContext value="day">
        <PhotoResult key={attempt} value={(uri, ok) => setPhotos((prev) => new Map(prev).set(`${key} ${uri}`, ok))}>
          <Drawing
            draw={(ref) => c.draw(ref, post)}
            onView={(view) => {
              drawn.current[key] = view;
            }}
          />
        </PhotoResult>
      </ThemeContext>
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
    <SheetFrame title={TITLE}>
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
            <View style={[styles.preview, { width: CARD.width * scale, height: CARD.height * scale }]} importantForAccessibility="no-hide-descendants">
              <View
                style={[
                  styles.full,
                  { left: (CARD.width * (scale - 1)) / 2, top: (CARD.height * (scale - 1)) / 2, transform: [{ scale }] },
                ]}>
                {drawing(c, false)}
              </View>
            </View>
          </Pressable>
        ))}
      </View>

      {canShareTo ? (
        <View style={styles.outOfSight} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {cards.map((c) => (
            <View key={c.key}>{drawing(c, true)}</View>
          ))}
        </View>
      ) : null}

      <View style={styles.actions}>
        {message ? (
          <AppText variant="caption" color="danger" style={styles.center} accessibilityLiveRegion="polite">
            {message}
          </AppText>
        ) : null}
        {failed ? (
          <Button
            label="Try again"
            icon="refresh"
            onPress={() => {
              clear();
              setPhotos(new Map());
              setAttempt(attempt + 1);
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
  preview: {
    overflow: 'hidden',
    borderRadius: radius.lg,
  },
  full: {
    ...CARD,
    position: 'absolute',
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
