import { useEffect, useRef, useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import { Modal, ScrollView, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Chip } from '@/components/chip';
import { HandText } from '@/components/hand-drawn';
import type { IconName } from '@/components/icon';
import { RoundButton } from '@/components/round-button';
import { BAR_TITLE, card as cardSurface, faded, radius, size, spacing } from '@/constants/theme';
import { canSaveToGallery, canShareTo, PLACES, SHARE_PLACES } from '@/lib/share-to';
import { ThemeContext, themedStyles } from '@/lib/theme';

import { CARD, PhotoResult, POST_CARD } from './cards';
import { useSendPicture, type SharedWith } from './use-send-picture';

/** How much of the page's width a card may take, so the next one shows at the edge. */
const PAGE_SHARE = 0.72;

type CardRef = Ref<ComponentRef<typeof View>>;

/** One picture to share. */
export type ShareCard<K extends string = string> = {
  key: K;
  label: string;
  /** Draws it the size of CARD, which fills a story. Its outer view takes the ref. */
  draw: (ref: CardRef) => ReactNode;
  /** Every photo on it, which has to load before it's shared. Null for one still being made. */
  photos: (string | null)[];
  /** The same for a post on X, the size of POST_CARD. */
  post: { draw: (ref: CardRef) => ReactNode; photos: (string | null)[] };
  /** A choice about the card, above the buttons. */
  setting?: ReactNode;
  /** What to do before it can be shared, in place of the share buttons. */
  first?: { label: string; icon: IconName; onPress: () => void };
  /** Another thing to do with it, below the share buttons. */
  other?: { label: string; onPress: () => void };
};

type Props<K extends string> = {
  /** What's shared, in words. */
  name: string;
  cards: ShareCard<K>[];
  /** Also offers the phone's own list of apps. */
  moreApps?: boolean;
  /** Something outside the sheet went wrong, or is going on. */
  problem?: string | null;
  busy?: boolean;
  /** The person moved on from the problem, so it can go. Without this, it stays. */
  onMovedOn?: () => void;
  /** Before photos that didn't load are tried again. */
  onRetry?: () => void;
  onShared?: (card: K, to: SharedWith) => void;
  onClose: () => void;
};

/**
 * The one page for sharing anything as a picture: swipe to a card, then post it. To share something
 * new, give this its cards.
 */
export function ShareSheet<K extends string>(props: Props<K>) {
  return (
    <Modal visible animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={props.onClose}>
      <Cards {...props} />
    </Modal>
  );
}

function Cards<K extends string>({ name, cards, moreApps, problem: outside, busy: outsideBusy, onMovedOn, onRetry, onShared, onClose }: Props<K>) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [room, setRoom] = useState(0);
  const [index, setIndex] = useState(0);
  const { send, sending: sharing, saved, failure, clear } = useSendPicture(name);
  /** Whether each photo was drawn, by "card photo". */
  const [photos, setPhotos] = useState<ReadonlyMap<string, boolean>>(new Map());
  /** Raised to load the photos again. */
  const [attempt, setAttempt] = useState(0);
  const pages = useRef<ScrollViewInstance>(null);
  const chips = useRef<ScrollViewInstance>(null);
  const chipLefts = useRef<Record<string, number>>({});
  const drawn = useRef<Record<string, ComponentRef<typeof View> | null>>({});

  const at = Math.min(index, cards.length - 1);
  const card = cards[at];

  const scale = Math.min(room / CARD.height, (width * PAGE_SHARE) / CARD.width);
  const cardWidth = CARD.width * scale;
  const step = cardWidth + spacing.md;

  const drawnPhotos = (key: string, uris: (string | null)[]) => uris.map((uri) => (uri ? photos.get(`${key} ${uri}`) : undefined));
  const results = [
    ...drawnPhotos(card.key, card.photos),
    ...(canShareTo ? drawnPhotos(`${card.key} post`, card.post.photos) : []),
  ];
  const ready = results.every((ok) => ok);
  const failed = results.includes(false);
  const message = failure ?? outside ?? (failed ? 'A photo didn’t load. Check your internet and try again.' : null);
  /** Every card keeps room for it, because the cards change size with what's below them. */
  const secondRow = canSaveToGallery || (moreApps && canShareTo) || cards.some((c) => c.other);
  const busy = sharing !== null || !!outsideBusy;

  // On a narrow phone the chips scroll too, so the picked one is kept in view.
  useEffect(() => {
    chips.current?.scrollTo({ x: Math.max(0, (chipLefts.current[card.key] ?? 0) - spacing.xxl * 2), animated: true });
  }, [card.key]);

  // The cards change size with the room they get, so the picked one is put back in the middle.
  const picked = useRef(index);
  useEffect(() => {
    picked.current = index;
  }, [index]);
  useEffect(() => {
    pages.current?.scrollTo({ x: picked.current * step, animated: false });
  }, [step]);

  const loadAgain = () => {
    clear();
    setPhotos(new Map());
    setAttempt(attempt + 1);
    onRetry?.();
  };

  /** The card a tapped chip is scrolling to: the ones it passes on the way aren't picked. */
  const goingTo = useRef<number | null>(null);
  const goTo = (to: number) => {
    clear();
    if (to !== at) goingTo.current = to;
    onMovedOn?.();
    setIndex(to);
    pages.current?.scrollTo({ x: to * step, animated: true });
  };

  const share = async (to: SharedWith) => {
    const post = to === 'x';
    const view = drawn.current[post ? `${card.key} post` : card.key];
    if (!view) return;
    onMovedOn?.();
    if (await send(view, post ? POST_CARD : CARD, to)) onShared?.(card.key, to);
  };

  /** Shared pictures look the same whatever theme the phone is on. */
  const onCard = (key: string, content: ReactNode) => (
    <ThemeContext value="day">
      <PhotoResult key={attempt} value={(uri, ok) => setPhotos((prev) => new Map(prev).set(`${key} ${uri}`, ok))}>
        {content}
      </PhotoResult>
    </ThemeContext>
  );

  return (
    <View style={[styles.page, { paddingTop: insets.top + spacing.lg, paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
      <View style={styles.header}>
        <HandText size={BAR_TITLE} accessibilityRole="header">
          Share it
        </HandText>
        <RoundButton icon="close" label="Close" onPress={onClose} />
      </View>

      <View style={styles.flex} onLayout={(e) => setRoom(e.nativeEvent.layout.height)}>
        {room > 0 ? (
          <ScrollView
            ref={pages}
            horizontal
            showsHorizontalScrollIndicator={false}
            snapToInterval={step}
            decelerationRate="fast"
            disableIntervalMomentum
            scrollEnabled={sharing === null}
            scrollEventThrottle={32}
            onScrollBeginDrag={() => {
              goingTo.current = null;
            }}
            onScroll={(e) => {
              const to = Math.round(e.nativeEvent.contentOffset.x / step);
              if (goingTo.current !== null && goingTo.current !== to) return;
              goingTo.current = null;
              setIndex(Math.min(Math.max(to, 0), cards.length - 1));
            }}
            contentContainerStyle={{ gap: spacing.md, paddingHorizontal: (width - cardWidth) / 2, alignItems: 'center' }}>
            {cards.map((c, i) => (
              <View
                key={c.key}
                accessible
                accessibilityLabel={`${c.label}: ${name}`}
                accessibilityElementsHidden={i !== at}
                importantForAccessibility={i === at ? 'yes' : 'no-hide-descendants'}
                style={[styles.preview, { width: cardWidth, height: CARD.height * scale }, i !== at && styles.aside]}>
                <View
                  style={[
                    CARD,
                    {
                      position: 'absolute',
                      left: (cardWidth - CARD.width) / 2,
                      top: (CARD.height * (scale - 1)) / 2,
                      transform: [{ scale }],
                    },
                  ]}>
                  {onCard(
                    c.key,
                    <Drawing
                      draw={c.draw}
                      onView={(view) => {
                        drawn.current[c.key] = view;
                      }}
                    />,
                  )}
                </View>
              </View>
            ))}
          </ScrollView>
        ) : null}
      </View>

      {canShareTo ? (
        <View style={styles.outOfSight} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {cards.map(({ key, post }) => (
            <View key={key}>
              {onCard(
                `${key} post`,
                <Drawing
                  draw={post.draw}
                  onView={(view) => {
                    drawn.current[`${key} post`] = view;
                  }}
                />,
              )}
            </View>
          ))}
        </View>
      ) : null}

      <ScrollView
        ref={chips}
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipBar}
        contentContainerStyle={styles.chips}>
        {cards.map((c, i) => (
          <View
            key={c.key}
            onLayout={(e) => {
              chipLefts.current[c.key] = e.nativeEvent.layout.x;
            }}>
            <Chip label={c.label} selected={i === at} onPress={() => sharing === null && goTo(i)} />
          </View>
        ))}
      </ScrollView>

      <View style={styles.controls}>
        {/* A message takes the setting's place, so the cards above never change size. */}
        {message ? (
          <View style={[styles.setting, styles.message]}>
            <AppText variant="caption" color="danger" numberOfLines={2} accessibilityLiveRegion="polite">
              {message}
            </AppText>
          </View>
        ) : card.setting ? (
          <View style={styles.setting}>{card.setting}</View>
        ) : null}
        {card.first || failed || (outside && onRetry) ? (
          <>
            {card.first ? (
              <Button {...card.first} loading={outsideBusy} />
            ) : (
              <Button label="Try again" icon="refresh" onPress={loadAgain} />
            )}
            {secondRow ? <View style={styles.second} /> : null}
          </>
        ) : (
          <>
            <View style={styles.buttons}>
              {(canShareTo ? PLACES : []).map((to) => (
                <View key={to} style={styles.flex}>
                  <Button
                    label={SHARE_PLACES[to].label}
                    onPress={() => void share(to)}
                    loading={sharing === to || !ready}
                    disabled={busy}
                  />
                </View>
              ))}
              {canShareTo ? null : (
                <View style={styles.flex}>
                  <Button label="Share" icon="share" onPress={() => void share('other')} loading={sharing === 'other' || !ready} disabled={busy} />
                </View>
              )}
            </View>
            {secondRow ? (
              <View style={[styles.buttons, styles.second]}>
                {card.other ? (
                  <View style={styles.grow}>
                    <Button compact variant="secondary" {...card.other} disabled={busy} />
                  </View>
                ) : null}
                {canSaveToGallery ? (
                  <View style={styles.grow}>
                    <Button
                      compact
                      variant="secondary"
                      label={saved ? 'Saved' : card.other ? 'Save' : 'Save to gallery'}
                      onPress={() => void share('gallery')}
                      loading={sharing === 'gallery'}
                      disabled={busy || !ready}
                    />
                  </View>
                ) : null}
                {moreApps && canShareTo ? (
                  <View style={styles.grow}>
                    <Button
                      compact
                      variant="secondary"
                      label="More apps"
                      icon={card.other ? undefined : 'share'}
                      onPress={() => void share('other')}
                      loading={sharing === 'other'}
                      disabled={busy || !ready}
                    />
                  </View>
                ) : null}
              </View>
            ) : null}
          </>
        )}
      </View>
    </View>
  );
}

/** A card, and the view of it that a picture is taken of. */
function Drawing({ draw, onView }: { draw: ShareCard['draw']; onView: (view: ComponentRef<typeof View> | null) => void }) {
  return draw(onView);
}

const useStyles = themedStyles((colors) => ({
  page: {
    flex: 1,
    gap: spacing.lg,
    backgroundColor: colors.background,
  },
  flex: {
    flex: 1,
  },
  /** As wide as its words need, and a fair part of what's left. */
  grow: {
    flexGrow: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
  },
  preview: {
    overflow: 'hidden',
    borderRadius: radius.lg,
  },
  aside: {
    opacity: faded.pressed,
  },
  outOfSight: {
    position: 'absolute',
    top: 0,
    left: -CARD.width * 4,
  },
  chipBar: {
    flexGrow: 0,
  },
  chips: {
    flexGrow: 1,
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  controls: {
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  buttons: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  second: {
    minHeight: size.compact,
  },
  setting: {
    ...cardSurface(colors),
    marginBottom: spacing.xs,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  // As tall as a switch, which it often stands in for.
  message: {
    justifyContent: 'center',
    minHeight: size.control + 2 * spacing.sm,
  },
}));
