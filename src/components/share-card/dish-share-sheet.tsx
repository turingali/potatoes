import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { describeError } from '@/api/client';
import { SwitchRow } from '@/components/switch-row';
import { faded } from '@/constants/theme';
import { track } from '@/lib/analytics';
import { pickPhoto, type PickedPhoto } from '@/lib/photos';
import { mainNumbers } from '@/lib/share-cards';
import type { ShareDish } from '@/lib/share-dish';

import { DayCard, PhotoCard, PrintCard, RecipeCard, StickerCard } from './cards';
import { ShareSheet, type ShareCard } from './share-sheet';
import { useDayToShare } from './use-day-to-share';

type CardStyle = 'recipe' | 'print' | 'photo' | 'sticker' | 'day';

type Props = {
  dish: ShareDish;
  visible: boolean;
  onClose: () => void;
};

/** Shares a meal, or a recipe from a video. */
export function DishShareSheet({ visible, ...props }: Props) {
  return visible ? <Dish {...props} /> : null;
}

function Dish({ dish, onClose }: Omit<Props, 'visible'>) {
  const [showNumbers, setShowNumbers] = useState(true);
  const [behind, setBehind] = useState<PickedPhoto | null>(null);
  const [picking, setPicking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const day = useDayToShare(dish.day);

  const choosePhoto = async () => {
    setProblem(null);
    setPicking(true);
    try {
      const chosen = await pickPhoto('library');
      if (chosen) setBehind(chosen);
    } catch (e) {
      setProblem(`Couldn’t open that photo. ${describeError(e)}`);
    } finally {
      setPicking(false);
    }
  };

  const setting = (hasNumbers: boolean) => (
    <View style={!hasNumbers && styles.off} pointerEvents={hasNumbers ? 'auto' : 'none'}>
      <SwitchRow
        label="Show the numbers"
        description={hasNumbers ? 'Calories and nutrients.' : 'This one has no numbers.'}
        value={showNumbers && hasNumbers}
        onChange={setShowNumbers}
      />
    </View>
  );

  const { numbers } = dish;
  const props = { dish, numbers: showNumbers ? numbers : null };
  const dishPhoto = dish.photo ? [dish.photo.uri] : [];
  const hasMain = !!numbers && mainNumbers(numbers).length > 0;

  const cards: ShareCard<CardStyle>[] = [
    {
      key: 'print',
      label: 'Print',
      draw: (ref) => <PrintCard ref={ref} {...props} />,
      photos: dishPhoto,
      post: { draw: (ref) => <PrintCard ref={ref} {...props} post />, photos: dishPhoto },
      setting: setting(!!numbers),
    },
    {
      key: 'sticker',
      label: 'Sticker',
      draw: (ref) => <StickerCard ref={ref} {...props} behind={behind} />,
      photos: behind ? [behind.uri] : [],
      post: { draw: (ref) => <StickerCard ref={ref} {...props} behind={behind} post />, photos: behind ? [behind.uri] : [] },
      setting: setting(hasMain),
      ...(behind
        ? { other: { label: 'Other photo', onPress: choosePhoto } }
        : { first: { label: 'Choose a photo to put it on', icon: 'photo', onPress: choosePhoto } }),
    },
  ];
  if (dish.photo) {
    cards.splice(1, 0, {
      key: 'photo',
      label: 'Photo',
      draw: (ref) => <PhotoCard ref={ref} {...props} />,
      photos: dishPhoto,
      post: { draw: (ref) => <PhotoCard ref={ref} {...props} post />, photos: dishPhoto },
      setting: setting(hasMain),
    });
  }
  if (dish.recipe) {
    cards.unshift({
      key: 'recipe',
      label: 'Recipe card',
      draw: (ref) => <RecipeCard ref={ref} {...props} />,
      photos: dishPhoto,
      post: { draw: (ref) => <RecipeCard ref={ref} {...props} post />, photos: dishPhoto },
      setting: setting(!!numbers && numbers.kcal > 0),
    });
  }
  // Last, because it arrives once the day has loaded.
  if (day) {
    cards.push({
      key: 'day',
      label: 'My day',
      draw: (ref) => <DayCard ref={ref} day={day} showKcal={showNumbers} />,
      photos: day.photos.map((p) => p.photo.uri),
      post: { draw: (ref) => <DayCard ref={ref} day={day} showKcal={showNumbers} post />, photos: day.photos.map((p) => p.photo.uri) },
      setting: setting(day.kcal > 0),
    });
  }

  return (
    <ShareSheet
      name={dish.name}
      cards={cards}
      moreApps
      problem={problem}
      busy={picking}
      onMovedOn={() => setProblem(null)}
      onShared={(card, to) => {
        const { photos } = cards.find((c) => c.key === card)!;
        track('card_shared', { has_photo: photos.length > 0, card, from: dish.from, to });
      }}
      onClose={onClose}
    />
  );
}

const styles = StyleSheet.create({
  off: {
    opacity: faded.off,
  },
});
