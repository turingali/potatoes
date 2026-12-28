import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';

import type { Meal } from '@/api/generated/model';
import { CookiePhoto, CookieShape, DishIllustration } from '@/components/cookie-shape';
import { formatAmount, formatNumber, formatTime, MEAL_TYPE_LABELS } from '@/lib/meals';
import { mealHasKcal } from '@/lib/nutrition';
import { usePendingPhoto } from '@/lib/photo-uploads';
import { themedStyles, useColors } from '@/lib/theme';

import { AppText } from './app-text';
import { photoSource } from './meal-photo';
import { PhotoPeek } from './photo-peek';
import { Sketch } from './hand-drawn';

type Props = {
  scale: number;
  meals: Meal[];
  onPressMeal: (meal: Meal) => void;
};

const shapes = ['scallop', 'clover', 'burst'] as const;

export function MealSection({ scale, meals, onPressMeal }: Props) {
  const ordered = [...meals].sort((a, b) => Date.parse(a.eatenAt) - Date.parse(b.eatenAt));
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingHorizontal: 6 * scale }}>
      {ordered.map((meal, index) => (
        <MealTile
          key={meal.id}
          meal={meal}
          onPress={() => onPressMeal(meal)}
          scale={scale}
          kind={shapes[index % shapes.length]}
        />
      ))}
    </ScrollView>
  );
}

type TileProps = {
  meal: Meal;
  onPress: () => void;
  scale: number;
  kind: (typeof shapes)[number];
};

function MealTile({ meal, onPress, scale, kind }: TileProps) {
  const colors = useColors();
  const styles = useStyles();
  const time = formatTime(meal.eatenAt);
  const single = meal.items.length === 1 ? meal.items[0] : null;
  // One item named like the meal: show its amount. Otherwise list what's in it.
  const detail =
    single && single.name === meal.name
      ? formatAmount(single.amount, single.unit)
      : meal.items.map((i) => i.name).join(', ');
  const amount = mealHasKcal(meal) ? formatNumber(meal.totals.kcal) : '—';
  const kcal = mealHasKcal(meal) ? `${amount} kcal` : 'no calories';
  const size = (kind === 'scallop' ? 120 : 124) * scale;

  // A photo still uploading shows from the phone until the server has it.
  const pending = usePendingPhoto(meal.id);
  const photo = pending
    ? { source: { uri: pending.photo.uri }, width: pending.photo.width, height: pending.photo.height }
    : meal.photo
      ? { source: photoSource(meal.photo), width: meal.photo.width, height: meal.photo.height }
      : null;

  // Hold to peek at the photo. Letting go closes it — unless the finger lifted right as it
  // opened (Android hands the touch to the popup), in which case a tap closes it.
  const [peeking, setPeeking] = useState(false);
  const peekOpenedAt = useRef(0);

  return (
    <>
      <Pressable
        onPress={onPress}
        onLongPress={
          photo
            ? () => {
                peekOpenedAt.current = Date.now();
                setPeeking(true);
              }
            : undefined
        }
        delayLongPress={300}
        onPressOut={() => {
          if (peeking && Date.now() - peekOpenedAt.current > 250) setPeeking(false);
        }}
        accessibilityRole="button"
        accessibilityLabel={`${MEAL_TYPE_LABELS[meal.mealType]}, ${meal.name}, ${detail}, ${time}, ${kcal}`}
        accessibilityHint={photo ? 'Opens the meal to edit. Hold to see the photo.' : 'Opens the meal to edit'}
        accessibilityActions={photo ? [{ name: 'longpress', label: 'See photo' }] : undefined}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === 'longpress') setPeeking(true);
        }}
        style={({ pressed }) => [styles.tile, { width: 126 * scale, opacity: pressed ? 0.7 : 1 }]}>
        <View style={[styles.thumb, { height: 124 * scale }]}>
          {photo ? (
            <CookiePhoto uri={photo.source.uri} cacheKey={pending ? undefined : meal.photo?.id} kind={kind} size={size} background={colors.background} />
          ) : (
            <CookieShape kind={kind} size={size} color="#ff9fb4">
              <DishIllustration name={`${meal.name} ${detail}`} size={size * 0.65} />
            </CookieShape>
          )}
          {pending ? (
            <View style={styles.uploading} accessibilityLabel="Photo uploading">
              <ActivityIndicator size="small" color={colors.onPhoto} />
            </View>
          ) : null}
        </View>
        <View style={[styles.badge, { height: 38 * scale, marginTop: -31 * scale, paddingHorizontal: 12 * scale }]}>
          <Text
            adjustsFontSizeToFit
            numberOfLines={1}
            maxFontSizeMultiplier={1}
            style={[styles.kcal, { fontSize: 29 * scale, lineHeight: 35 * scale }]}>
            {amount}
          </Text>
        </View>
        <View style={[styles.nameRow, { marginTop: 10 * scale }]}>
          <AppText numberOfLines={2} style={[styles.name, { fontSize: 15 * scale, lineHeight: 18 * scale }]}>
            {meal.name}
          </AppText>
          {meal.sharedAt ? (
            <View accessible accessibilityLabel="Pinned to the Tavern">
              <Sketch name="pin" size={18} />
            </View>
          ) : null}
        </View>
        <AppText variant="caption" style={{ fontSize: 13 * scale, lineHeight: 16 * scale }}>
          {time}
        </AppText>
      </Pressable>
      {photo ? (
        <PhotoPeek
          visible={peeking}
          onClose={() => setPeeking(false)}
          source={photo.source}
          width={photo.width}
          height={photo.height}
          title={meal.name}
          subtitle={`${detail} · ${time} · ${kcal}`}
        />
      ) : null}
    </>
  );
}

const useStyles = themedStyles((colors) => ({
  tile: {
    alignItems: 'center',
  },
  badge: {
    maxWidth: '95%',
    backgroundColor: colors.text,
    justifyContent: 'center',
    borderRadius: 40,
  },
  kcal: {
    fontFamily: 'RoundedBlack',
    color: colors.background,
    includeFontPadding: false,
    letterSpacing: -1.2,
  },
  thumb: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  uploading: {
    position: 'absolute',
    padding: 8,
    borderRadius: 40,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 3,
  },
  name: {
    flexShrink: 1,
    textAlign: 'center',
  },
}));
