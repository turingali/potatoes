import { startOfDay } from 'date-fns';
import * as Sharing from 'expo-sharing';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Modal, ScrollView, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';

import { describeError } from '@/api/client';
import { useListMeals, useListSupplementIntakes } from '@/api/generated/endpoints';
import { Button } from '@/components/button';
import { Chip } from '@/components/chip';
import { showAlert } from '@/components/dialog';
import { HandText } from '@/components/hand-drawn';
import { RoundButton } from '@/components/round-button';
import { SwitchRow } from '@/components/switch-row';
import { BAR_TITLE, card, faded, radius, spacing } from '@/constants/theme';
import { track } from '@/lib/analytics';
import { dayRange } from '@/lib/meals';
import { pickPhoto, type PickedPhoto } from '@/lib/photos';
import { dayToShare, type ShareDish } from '@/lib/share-dish';
import { ThemeContext, themedStyles } from '@/lib/theme';

import { CARD, DayCard, PhotoCard, PhotoDrawn, PrintCard, RecipeCard, StickerCard } from './cards';

const EXPORT = { width: 1080, height: 1920 };
/** How much of the page's width a card may take, so the next one shows at the edge. */
const PAGE_SHARE = 0.72;

export type CardStyle = 'recipe' | 'print' | 'photo' | 'sticker' | 'day';

const LABELS: Record<CardStyle, string> = {
  recipe: 'Recipe card',
  print: 'Print',
  photo: 'Photo',
  sticker: 'Sticker',
  day: 'My day',
};

type Props = {
  dish: ShareDish;
  visible: boolean;
  onClose: () => void;
  /** Set for a recipe that can also be sent as a web page. */
  onSendLink?: () => void;
};

/** Swipe to a card, then share it as a picture through the phone's own share sheet. */
export function ShareSheet({ visible, onClose, ...props }: Props) {
  return (
    <Modal visible={visible} animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      {visible ? <Cards {...props} onClose={onClose} /> : null}
    </Modal>
  );
}

function Cards({ dish, onClose, onSendLink }: Omit<Props, 'visible'>) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [room, setRoom] = useState(0);
  const [index, setIndex] = useState(0);
  const [showNumbers, setShowNumbers] = useState(true);
  const [behind, setBehind] = useState<PickedPhoto | null>(null);
  const [picking, setPicking] = useState(false);
  const [sharing, setSharing] = useState(false);
  /** Photos that are on the screen, as "card photo". */
  const [drawn, setDrawn] = useState<ReadonlySet<string>>(new Set());
  const pages = useRef<ScrollViewInstance>(null);
  const chips = useRef<ScrollViewInstance>(null);
  const chipLefts = useRef<Partial<Record<CardStyle, number>>>({});
  const cards = useRef<Partial<Record<CardStyle, ComponentRef<typeof View> | null>>>({});

  const range = dayRange(startOfDay(dish.day ?? new Date()));
  const dayMeals = useListMeals(range, { query: { enabled: !!dish.day } });
  const dayIntakes = useListSupplementIntakes(range, { query: { enabled: !!dish.day } });
  const day =
    dish.day && dayMeals.data && dayIntakes.data
      ? dayToShare(dish.day, dayMeals.data.meals, dayIntakes.data.intakes)
      : null;

  const kinds: CardStyle[] = [
    ...(dish.recipe ? (['recipe'] as const) : []),
    'print',
    ...(dish.photo ? (['photo'] as const) : []),
    'sticker',
    // Last, because it arrives once the day has loaded.
    ...(day ? (['day'] as const) : []),
  ];
  const kind = kinds[Math.min(index, kinds.length - 1)];

  const scale = Math.min(room / CARD.height, (width * PAGE_SHARE) / CARD.width);
  const cardWidth = CARD.width * scale;
  const step = cardWidth + spacing.md;

  const photosOn: Record<CardStyle, string[]> = {
    recipe: dish.photo ? [dish.photo.uri] : [],
    print: dish.photo ? [dish.photo.uri] : [],
    photo: dish.photo ? [dish.photo.uri] : [],
    sticker: behind ? [behind.uri] : [],
    day: day?.photos.map((p) => p.photo.uri) ?? [],
  };
  const ready = photosOn[kind].every((uri) => drawn.has(`${kind} ${uri}`));
  const hasNumbers = kind === 'day' ? !!day && day.kcal > 0 : !!dish.numbers;
  const needsPhoto = kind === 'sticker' && !behind;
  const busy = sharing || picking;

  // On a narrow phone the chips scroll too, so the picked one is kept in view.
  useEffect(() => {
    chips.current?.scrollTo({ x: Math.max(0, (chipLefts.current[kind] ?? 0) - spacing.xxl * 2), animated: true });
  }, [kind]);

  const goTo = (to: number) => {
    setIndex(to);
    pages.current?.scrollTo({ x: to * step, animated: true });
  };

  const choosePhoto = async () => {
    setPicking(true);
    try {
      const picked = await pickPhoto('library');
      if (picked) setBehind(picked);
    } catch (e) {
      showAlert('Couldn’t open that photo', describeError(e));
    } finally {
      setPicking(false);
    }
  };

  const share = async () => {
    const view = cards.current[kind];
    if (!view) return;
    setSharing(true);
    try {
      if (!(await Sharing.isAvailableAsync())) {
        showAlert('Sharing isn’t available', 'This phone doesn’t offer a share sheet for images.');
        return;
      }
      const uri = await captureRef(view, { format: 'jpg', quality: 0.95, result: 'tmpfile', ...EXPORT });
      await Sharing.shareAsync(uri, { mimeType: 'image/jpeg', UTI: 'public.jpeg', dialogTitle: `Share ${dish.name}` });
      track('card_shared', { has_photo: photosOn[kind].length > 0, card: kind, from: dish.from });
    } catch (e) {
      showAlert('Couldn’t make the picture', describeError(e));
    } finally {
      setSharing(false);
    }
  };

  const draw = (k: CardStyle) => {
    const ref = (view: ComponentRef<typeof View> | null) => {
      cards.current[k] = view;
    };
    const props = { ref, dish, numbers: showNumbers ? dish.numbers : null };
    if (k === 'recipe') return <RecipeCard {...props} />;
    if (k === 'print') return <PrintCard {...props} />;
    if (k === 'photo') return <PhotoCard {...props} />;
    if (k === 'sticker') return <StickerCard {...props} behind={behind} />;
    return day ? <DayCard ref={ref} day={day} showKcal={showNumbers} /> : null;
  };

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
            scrollEnabled={!sharing}
            scrollEventThrottle={32}
            onScroll={(e) => {
              if (sharing) return;
              const at = Math.round(e.nativeEvent.contentOffset.x / step);
              setIndex(Math.min(Math.max(at, 0), kinds.length - 1));
            }}
            contentContainerStyle={{ gap: spacing.md, paddingHorizontal: (width - cardWidth) / 2, alignItems: 'center' }}>
            {kinds.map((k) => (
              <View
                key={k}
                accessible
                accessibilityLabel={`${LABELS[k]} of ${dish.name}`}
                accessibilityElementsHidden={k !== kind}
                importantForAccessibility={k === kind ? 'yes' : 'no-hide-descendants'}
                style={[styles.preview, { width: cardWidth, height: CARD.height * scale }, k !== kind && styles.aside]}>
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
                  {/* Shared pictures look the same whatever theme the phone is on. */}
                  <ThemeContext value="day">
                    <PhotoDrawn value={(uri) => setDrawn((prev) => new Set(prev).add(`${k} ${uri}`))}>{draw(k)}</PhotoDrawn>
                  </ThemeContext>
                </View>
              </View>
            ))}
          </ScrollView>
        ) : null}
      </View>

      <ScrollView
        ref={chips}
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipBar}
        contentContainerStyle={styles.chips}>
        {kinds.map((k, i) => (
          <View
            key={k}
            onLayout={(e) => {
              chipLefts.current[k] = e.nativeEvent.layout.x;
            }}>
            <Chip label={LABELS[k]} selected={k === kind} onPress={() => !sharing && goTo(i)} />
          </View>
        ))}
      </ScrollView>

      <View style={styles.controls}>
        <View style={[styles.setting, !hasNumbers && styles.off]} pointerEvents={hasNumbers ? 'auto' : 'none'}>
          <SwitchRow
            label="Show the numbers"
            description={hasNumbers ? 'Calories and nutrients.' : 'This one has no numbers.'}
            value={showNumbers && hasNumbers}
            onChange={setShowNumbers}
          />
        </View>
        {needsPhoto ? (
          <Button label="Choose a photo to put it on" icon="photo" onPress={choosePhoto} loading={picking} />
        ) : (
          <Button label="Share" icon="share" onPress={share} loading={sharing || !ready} disabled={busy} />
        )}
        {kind === 'sticker' && behind ? (
          <Button label="Use another photo" variant="ghost" onPress={choosePhoto} disabled={busy} />
        ) : onSendLink ? (
          <Button label="Send a link to the recipe" icon="link" variant="ghost" onPress={onSendLink} disabled={busy} />
        ) : null}
      </View>
    </View>
  );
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
  setting: {
    ...card(colors),
    marginBottom: spacing.xs,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  off: {
    opacity: faded.off,
  },
}));
