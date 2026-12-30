import { format } from 'date-fns';
import { Image as CachedImage } from 'expo-image';
import { createContext, use, useEffect, useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { HandText, Sketch } from '@/components/hand-drawn';
import { border, spacing, type ColorName } from '@/constants/theme';
import { formatNumber } from '@/lib/meals';
import { ingredientLines, mainNumbers, type ShareNumbers } from '@/lib/share-cards';
import type { ShareDay, ShareDish, SharePhoto } from '@/lib/share-dish';
import { themedStyles } from '@/lib/theme';

/**
 * Cards are laid out at one size, so words are the same size on every phone, and shared at
 * 1080 × 1920, which fills an Instagram or WhatsApp story.
 */
export const CARD = { width: 360, height: 640 } as const;

/** 4:5, about as tall as X shows a picture without cutting it off. */
export const POST_CARD = { width: 360, height: 450 } as const;

/** Darkens the bottom of a photo, so white words can be read on any. */
const SHADE = require('@/assets/photo-shade.png');
/** The narrowest place a name is written: the recipe card's paper. */
const NAME_WIDTH = CARD.width - 2 * spacing.xl - 2 * spacing.md;

const MARKER = require('@/assets/marker-line.png');
/** The marker's yellow, behind pinned paper. */
const YELLOW = '#F6C945';

type CardProps = {
  ref: Ref<ComponentRef<typeof View>>;
  dish: ShareDish;
  numbers: ShareNumbers | null;
  /** The size of POST_CARD instead of CARD. */
  post?: boolean;
};

/** Told whether each photo on a card was drawn, so a card is never shared with a blank in it. */
export const PhotoResult = createContext<(uri: string, ok: boolean) => void>(() => {});

// ---- Pieces ----

/** Card words never grow with the phone's text size: the picture is the same for everyone. */
export function Hand({ size, color, lines = 1, center, children }: { size: number; color?: ColorName; lines?: number; center?: boolean; children: ReactNode }) {
  return (
    <HandText
      size={size}
      color={color}
      allowFontScaling={false}
      numberOfLines={lines}
      adjustsFontSizeToFit
      minimumFontScale={0.6}
      style={center && cardStyles.center}>
      {children}
    </HandText>
  );
}

/**
 * Uses React Native's own Image, which Android can draw into a picture. It can't read expo-image's
 * cache by key, so this asks for the file, and falls back to downloading.
 */
export function CardPhoto({ photo }: { photo: SharePhoto }) {
  const report = use(PhotoResult);
  const { uri: url, cacheKey } = photo;
  const [found, setFound] = useState<{ url: string; uri: string } | null>(null);
  useEffect(() => {
    if (!cacheKey) return;
    let cancelled = false;
    CachedImage.getCachePathAsync(cacheKey)
      .catch(() => null)
      .then((path) => {
        if (!cancelled) setFound({ url, uri: path ? (path.startsWith('/') ? `file://${path}` : path) : url });
      });
    return () => {
      cancelled = true;
    };
  }, [cacheKey, url]);
  const uri = !cacheKey ? url : found?.url === url ? found.uri : undefined;
  if (!uri) return null;
  return (
    <Image
      source={{ uri }}
      style={StyleSheet.absoluteFill}
      resizeMode="cover"
      fadeDuration={0}
      onLoad={() => report(url, true)}
      onError={() => report(url, false)}
    />
  );
}

/** A dish's name on two lines at most, smaller when it's long, so no word is split or cut off. */
function Name({ size, color, center, children }: { size: number; color?: ColorName; center?: boolean; children: string }) {
  const longestWord = Math.max(...children.split(' ').map((word) => word.length), 1);
  const fits = Math.min(NAME_WIDTH / (longestWord * 0.5), (NAME_WIDTH * 1.7) / (children.length * 0.45));
  return (
    <Hand size={Math.round(Math.min(size, Math.max(fits, 24)))} color={color} lines={2} center={center}>
      {children}
    </Hand>
  );
}

function PhotoOrBowl({ photo }: { photo: SharePhoto | null }) {
  return photo ? <CardPhoto photo={photo} /> : <Sketch name="bowl" size={120} />;
}

export function Brand({ color }: { color: ColorName }) {
  return (
    <View style={cardStyles.brand}>
      <Sketch name="banana" size={28} />
      <Hand size={25} color={color}>
        potatoes
      </Hand>
    </View>
  );
}

const GRAMS = [
  { field: 'proteinG', label: 'Protein', color: 'protein' },
  { field: 'carbsG', label: 'Carbs', color: 'carbs' },
  { field: 'fatG', label: 'Fat', color: 'fat' },
  { field: 'fiberG', label: 'Fiber', color: 'fiber' },
] as const;

const knownGrams = (n: ShareNumbers) => GRAMS.filter(({ field }) => Math.round(n[field]) > 0);

/** "462", or "462+" when some of it isn't counted. */
const kcalText = (n: { kcal: number; partial?: boolean }) => `${formatNumber(n.kcal)}${n.partial ? '+' : ''}`;

const numberText = (n: ShareNumbers) =>
  mainNumbers(n).map(({ value, label }) => ({ label, value: label === 'kcal' ? kcalText(n) : `${value}g` }));

// ---- Cards ----

/** The meal page's print, on blue. */
export function PrintCard({ ref, dish, numbers, post }: CardProps) {
  const styles = useStyles();
  return (
    <View ref={ref} collapsable={false} style={[styles.card, styles.printCard, post && styles.post]}>
      <View style={styles.heading}>
        <Name size={post ? 32 : 42} color="onPhoto" center>
          {dish.name}
        </Name>
        <Hand size={post ? 20 : 24} color="onBackdropQuiet" center>
          {dish.detail}
        </Hand>
      </View>
      <View style={styles.print}>
        <View style={[styles.printPhoto, post && styles.printPhotoPost]}>
          <PhotoOrBowl photo={dish.photo} />
        </View>
        {numbers ? (
          <>
            {numbers.kcal > 0 ? (
              <View style={styles.kcal}>
                <Hand size={42}>{kcalText(numbers)}</Hand>
                <Hand size={26} color="textSecondary">
                  kcal
                </Hand>
              </View>
            ) : null}
            {knownGrams(numbers).length > 0 ? (
              <View style={[styles.grams, numbers.kcal > 0 && styles.divided]}>
                {knownGrams(numbers).map(({ field, label, color }) => (
                  <View key={field} style={styles.gram}>
                    <Hand size={26} color={color}>{`${Math.round(numbers[field])}g`}</Hand>
                    <Hand size={18} color="textSecondary">
                      {label}
                    </Hand>
                  </View>
                ))}
              </View>
            ) : null}
          </>
        ) : (
          <View style={styles.printEdge} />
        )}
      </View>
      <Brand color="onPhoto" />
    </View>
  );
}

/** The photo fills the card. Only for a dish that has one. */
export function PhotoCard({ ref, dish, numbers, post }: CardProps) {
  const styles = useStyles();
  return (
    <View ref={ref} collapsable={false} style={[styles.card, styles.photoCard, post && styles.post]}>
      {dish.photo ? <CardPhoto photo={dish.photo} /> : null}
      <Image source={SHADE} style={styles.shade} resizeMode="stretch" fadeDuration={0} />
      <Name size={62} color="onPhoto">
        {dish.name}
      </Name>
      <Image source={MARKER} style={styles.marker} resizeMode="stretch" fadeDuration={0} />
      {numbers && mainNumbers(numbers).length > 0 ? (
        <Hand size={27} color="onPhoto">
          {numberText(numbers)
            .slice(0, 2)
            .map((n) => `${n.value} ${n.label}`)
            .join(' · ')}
        </Hand>
      ) : null}
      <Brand color="onPhoto" />
    </View>
  );
}

/** The dish's name and numbers on top of any photo from the phone. */
export function StickerCard({ ref, dish, numbers, behind, post }: CardProps & { behind: SharePhoto | null }) {
  const styles = useStyles();
  return (
    <View ref={ref} collapsable={false} style={[styles.card, styles.stickerCard, post && styles.post]}>
      {behind ? <CardPhoto photo={behind} /> : null}
      <Image source={SHADE} style={styles.shade} resizeMode="stretch" fadeDuration={0} />
      <Sketch name="bowl" size={88} />
      <Name size={52} color="onPhoto" center>
        {dish.name}
      </Name>
      <Image source={MARKER} style={styles.marker} resizeMode="stretch" fadeDuration={0} />
      {numbers ? (
        <View style={styles.stickerNumbers}>
          {numberText(numbers).map((n) => (
            <View key={n.label} style={styles.stickerNumber}>
              <Hand size={38} color="onPhoto">
                {n.value}
              </Hand>
              <Hand size={22} color="onPhoto">
                {n.label}
              </Hand>
            </View>
          ))}
        </View>
      ) : null}
      <Brand color="onPhoto" />
    </View>
  );
}

const DAY_TILTS = ['-4deg', '3deg', '2deg', '-3deg'];

/** Every photo from one day. */
export function DayCard({ ref, day, showKcal, post }: Pick<CardProps, 'ref' | 'post'> & { day: ShareDay; showKcal: boolean }) {
  const styles = useStyles();
  return (
    <View ref={ref} collapsable={false} style={[styles.card, styles.dayCard, post && styles.post]}>
      <View>
        <Hand size={post ? 36 : 50}>What I ate</Hand>
        <Hand size={post ? 20 : 25} color="textSecondary">
          {format(day.date, 'EEEE, d MMMM')}
        </Hand>
      </View>
      <View style={styles.dayPhotos}>
        {day.photos.map((p, i) => (
          <View key={p.id} style={[styles.dayPrint, { transform: [{ rotate: DAY_TILTS[i] }] }]}>
            <View style={[styles.dayPhoto, post && styles.dayPhotoPost]}>
              <CardPhoto photo={p.photo} />
            </View>
            <Hand size={21} center>
              {p.label}
            </Hand>
          </View>
        ))}
      </View>
      <View style={styles.dayFooter}>
        {showKcal && day.kcal > 0 ? <Hand size={30}>{`${kcalText(day)} kcal`}</Hand> : <View />}
        <Brand color="ink" />
      </View>
    </View>
  );
}

/** A longer name can take a second line, which leaves room for fewer ingredients. */
const ONE_LINE_NAME = 14;

/** What goes in it, like a card from a recipe box. */
export function RecipeCard({ ref, dish, numbers, post }: CardProps) {
  const styles = useStyles();
  if (!dish.recipe) return null;
  const { shown, more } = ingredientLines(
    dish.recipe.ingredients,
    (post ? (dish.photo ? 4 : 7) : dish.photo ? 7 : 11) - (dish.name.length > ONE_LINE_NAME ? 2 : 0),
  );
  return (
    <View ref={ref} collapsable={false} style={[styles.card, styles.recipeCard, post && styles.post]}>
      <View style={styles.recipePaper}>
        <View style={styles.pin}>
          <Sketch name="pin" size={30} />
        </View>
        {dish.photo ? (
          <View style={[styles.recipePhoto, post && styles.recipePhotoPost]}>
            <CardPhoto photo={dish.photo} />
          </View>
        ) : null}
        <View style={styles.recipeTitle}>
          <Name size={36}>
            {dish.name}
          </Name>
          <Hand size={20} color="textSecondary">
            {dish.recipe.about}
          </Hand>
          {numbers && numbers.kcal > 0 ? (
            <Hand size={20} color="textSecondary">{`${kcalText(numbers)} kcal each`}</Hand>
          ) : null}
        </View>
        {shown.map((line, i) => (
          <View key={i} style={[styles.divided, styles.ingredient]}>
            <HandText size={22} color="text" allowFontScaling={false} numberOfLines={1}>
              {line}
            </HandText>
          </View>
        ))}
        {more > 0 ? (
          <View style={[styles.divided, styles.ingredient]}>
            <Hand size={20} color="textSecondary">{`+ ${more} more`}</Hand>
          </View>
        ) : null}
      </View>
      <Brand color="ink" />
    </View>
  );
}

const cardStyles = StyleSheet.create({
  center: {
    textAlign: 'center',
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
});

const useStyles = themedStyles((colors) => {
  const paper = {
    backgroundColor: colors.surface,
    boxShadow: `0px 10px 24px ${colors.text}40`,
  };
  return {
    // Instagram's own bars cover the top and bottom of a story, so words stay clear of both.
    card: {
      ...CARD,
      overflow: 'hidden',
    },
    /** Nothing covers a post, so its words can go nearer the edges. */
    post: {
      ...POST_CARD,
      paddingTop: spacing.xl,
      paddingBottom: spacing.lg,
    },
    printCard: {
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingTop: 52,
      paddingBottom: 52,
      paddingHorizontal: spacing.xl,
      backgroundColor: colors.accentFill,
    },
    heading: {
      alignSelf: 'stretch',
    },
    print: {
      ...paper,
      width: 264,
      padding: spacing.md,
      paddingBottom: spacing.sm,
      borderRadius: spacing.sm,
      transform: [{ rotate: '-3deg' }],
    },
    printPhoto: {
      aspectRatio: 1 / 0.84,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
      borderRadius: spacing.xs,
      backgroundColor: colors.accentSoft,
    },
    printPhotoPost: {
      aspectRatio: 1 / 0.58,
    },
    // The deeper bottom edge of an instant print.
    printEdge: {
      height: 36,
    },
    kcal: {
      flexDirection: 'row',
      alignItems: 'baseline',
      justifyContent: 'center',
      gap: spacing.sm,
    },
    grams: {
      flexDirection: 'row',
      paddingTop: spacing.xs,
    },
    gram: {
      flex: 1,
      alignItems: 'center',
    },
    divided: {
      borderTopWidth: border.touch,
      borderStyle: 'dashed',
      borderTopColor: colors.border,
    },
    photoCard: {
      justifyContent: 'flex-end',
      gap: spacing.xs,
      paddingHorizontal: spacing.xl,
      paddingBottom: 72,
      backgroundColor: colors.text,
    },
    shade: {
      ...StyleSheet.absoluteFill,
      width: '100%',
      height: '100%',
    },
    marker: {
      width: 180,
      height: 12,
    },
    stickerCard: {
      alignItems: 'center',
      justifyContent: 'flex-end',
      gap: spacing.sm,
      paddingHorizontal: spacing.xl,
      paddingBottom: 72,
      backgroundColor: colors.textTertiary,
    },
    stickerNumbers: {
      flexDirection: 'row',
      gap: spacing.xl,
    },
    stickerNumber: {
      alignItems: 'center',
    },
    dayCard: {
      justifyContent: 'space-between',
      paddingTop: 56,
      paddingBottom: 56,
      paddingHorizontal: spacing.xl,
      backgroundColor: colors.accentSoft,
    },
    dayPhotos: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      gap: spacing.md,
    },
    dayPrint: {
      ...paper,
      width: 150,
      padding: spacing.sm,
      paddingBottom: spacing.xs,
      borderRadius: spacing.sm,
    },
    dayPhoto: {
      aspectRatio: 1 / 0.84,
      overflow: 'hidden',
      borderRadius: spacing.xs,
      backgroundColor: colors.surfaceMuted,
    },
    dayPhotoPost: {
      aspectRatio: 1 / 0.62,
    },
    dayFooter: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    recipeCard: {
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingTop: 60,
      paddingBottom: 40,
      paddingHorizontal: spacing.xl,
      backgroundColor: YELLOW,
    },
    recipePaper: {
      ...paper,
      alignSelf: 'stretch',
      padding: spacing.md,
      borderRadius: spacing.md,
      transform: [{ rotate: '-1deg' }],
    },
    pin: {
      position: 'absolute',
      top: -16,
      alignSelf: 'center',
      zIndex: 1,
    },
    recipePhoto: {
      height: 136,
      overflow: 'hidden',
      borderRadius: spacing.xs,
      backgroundColor: colors.surfaceMuted,
    },
    recipePhotoPost: {
      height: 88,
    },
    recipeTitle: {
      paddingVertical: spacing.xs,
    },
    ingredient: {
      paddingVertical: 2,
    },
  };
});
