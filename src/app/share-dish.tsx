import { useLocalSearchParams } from 'expo-router';
import { useRef, useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import { Pressable, View } from 'react-native';

import { describeError } from '@/api/client';
import type { TavernPost } from '@/api/generated/model';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { CARD, DayCard, PhotoResult, PrintCard } from '@/components/share-card/cards';
import { useDayToShare } from '@/components/share-card/use-day-to-share';
import { useSendPicture, type SharedWith } from '@/components/share-card/use-send-picture';
import { SheetFrame } from '@/components/sheet-frame';
import { ErrorSheet, LoadingSheet } from '@/components/sheet-states';
import { border, radius, spacing } from '@/constants/theme';
import { track } from '@/lib/analytics';
import { usePendingPhoto } from '@/lib/photo-uploads';
import { dishFromPost } from '@/lib/share-dish';
import { canSaveToGallery, canShareTo, POST_PLACES, SHARE_PLACES } from '@/lib/share-to';
import { useBoardDish, type DishParams } from '@/lib/tavern';
import { ThemeContext, themedStyles } from '@/lib/theme';

const TITLE = 'Share it';
/** How big a card is shown, for its real size. */
const SCALE = 0.4;

type CardKey = 'print' | 'day';
type ShareCard = { key: CardKey; label: string; photos: string[]; draw: (ref: Ref<ComponentRef<typeof View>>) => ReactNode };

/** Send your own Tavern dish as a picture. ?id=, and the board it's on */
export default function ShareDishScreen() {
  const { feed, post, looking } = useBoardDish(useLocalSearchParams<DishParams>());
  if (post) return <ShareDish post={post} />;
  if (feed.isPending || looking) return <LoadingSheet title={TITLE} />;
  return (
    <ErrorSheet
      title={TITLE}
      message={feed.isError ? describeError(feed.error) : 'This dish isn’t on the board.'}
      retry={feed.refetch}
    />
  );
}

function ShareDish({ post }: { post: TavernPost }) {
  const styles = useStyles();
  const dish = dishFromPost(post, usePendingPhoto(post.id)?.photo);
  const day = useDayToShare(dish.day);
  const { send, sending, saved, failure, clear } = useSendPicture(dish.name);
  const [picked, setPicked] = useState<CardKey>('print');
  /** Whether each photo was drawn, by "card photo". */
  const [photos, setPhotos] = useState<ReadonlyMap<string, boolean>>(new Map());
  /** Raised to load the photos again. */
  const [attempt, setAttempt] = useState(0);
  const drawn = useRef<Partial<Record<CardKey, ComponentRef<typeof View> | null>>>({});

  const cards: ShareCard[] = [
    {
      key: 'print',
      label: dish.name,
      photos: dish.photo ? [dish.photo.uri] : [],
      draw: (ref) => <PrintCard ref={ref} dish={dish} numbers={dish.numbers} />,
    },
  ];
  if (day) {
    cards.push({
      key: 'day',
      label: 'My day',
      photos: day.photos.map((p) => p.photo.uri),
      draw: (ref) => <DayCard ref={ref} day={day} showKcal />,
    });
  }
  const card = cards.find((c) => c.key === picked) ?? cards[0];
  const results = card.photos.map((uri) => photos.get(`${card.key} ${uri}`));
  const failed = results.includes(false);
  const ready = results.every((ok) => ok);
  const message = failure ?? (failed ? 'A photo didn’t load. Check your internet and try again.' : null);

  const share = async (to: SharedWith) => {
    const view = drawn.current[card.key];
    if (view && (await send(view, CARD, to))) {
      track('card_shared', { has_photo: card.photos.length > 0, card: card.key, from: 'tavern', to });
    }
  };

  const button = (to: SharedWith, label: string, look?: { icon?: 'share'; primary?: boolean }) => (
    <View key={to} style={!look?.primary && styles.flex}>
      <Button
        label={label}
        icon={look?.icon}
        variant={look?.primary ? 'primary' : 'secondary'}
        onPress={() => void share(to)}
        loading={sending === to || (!!look?.primary && !ready)}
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
            <View style={styles.preview} importantForAccessibility="no-hide-descendants">
              <View style={styles.full}>
                <ThemeContext value="day">
                  <PhotoResult
                    key={attempt}
                    value={(uri, ok) => setPhotos((prev) => new Map(prev).set(`${c.key} ${uri}`, ok))}>
                    <Drawing
                      draw={c.draw}
                      onView={(view) => {
                        drawn.current[c.key] = view;
                      }}
                    />
                  </PhotoResult>
                </ThemeContext>
              </View>
            </View>
          </Pressable>
        ))}
      </View>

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
            {canShareTo
              ? button('whatsapp', SHARE_PLACES.whatsapp.label, { icon: 'share', primary: true })
              : button('other', 'Share', { icon: 'share', primary: true })}
            {canShareTo ? <View style={styles.row}>{POST_PLACES.map((to) => button(to, SHARE_PLACES[to].label))}</View> : null}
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
function Drawing({ draw, onView }: { draw: ShareCard['draw']; onView: (view: ComponentRef<typeof View> | null) => void }) {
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
    width: CARD.width * SCALE,
    height: CARD.height * SCALE,
    overflow: 'hidden',
    borderRadius: radius.lg,
  },
  full: {
    ...CARD,
    position: 'absolute',
    left: (CARD.width * (SCALE - 1)) / 2,
    top: (CARD.height * (SCALE - 1)) / 2,
    transform: [{ scale: SCALE }],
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
