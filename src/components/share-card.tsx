import { format as formatDate, isToday, startOfDay } from 'date-fns';
import { Image as CachedImage } from 'expo-image';
import * as Sharing from 'expo-sharing';
import { useEffect, useRef, useState, type ComponentRef, type Ref } from 'react';
import {
  Image,
  Modal,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { describeError } from '@/api/client';
import { useListMeals, useListSupplementIntakes } from '@/api/generated/endpoints';
import type { Meal, SupplementIntake, TavernPost } from '@/api/generated/model';
import { colors, radius, spacing } from '@/constants/theme';
import { track } from '@/lib/analytics';
import { dayRange, formatNumber, MEAL_TYPE_LABELS, type MealType } from '@/lib/meals';
import { qualityStar } from '@/lib/tavern';

import { AppText } from './app-text';
import { Button } from './button';
import { Chip } from './chip';
import { toneFor } from './cook-badge';
import { showAlert } from './dialog';
import { MacroLine } from './macro-line';
import { PixelText, Sprite } from './pixel';
import { QualityStar } from './quality-star';
import { Skeleton } from './skeleton';
import { SummaryCard } from './summary-card';

/**
 * Both pictures are laid out at a fixed 360-point width (so text is the same size on every
 * phone) and exported at 1080 px wide. The on-screen preview is just scaled down.
 */
const BASE_WIDTH = 360;
const EXPORT_WIDTH = 1080;

type Format = 'post' | 'story';

const FORMATS: Record<Format, { label: string; ratio: number; description: string }> = {
  // 1080 × 1350: Instagram feed, WhatsApp, X.
  post: { label: 'Post', ratio: 5 / 4, description: 'Square-ish picture for feeds and chats' },
  // 1080 × 1920: Instagram and WhatsApp stories.
  story: { label: 'Story', ratio: 16 / 9, description: 'Tall picture for stories' },
};

type Props = {
  post: TavernPost;
  visible: boolean;
  onClose: () => void;
};

/**
 * Preview of a dish as a shareable picture, with a Share button that opens the phone's share
 * sheet (Instagram, WhatsApp, …). Like an activity card: photo, dish, numbers, cook and app name.
 */
export function ShareCardSheet({ post, visible, onClose }: Props) {
  const window = useWindowDimensions();
  const cardRef = useRef<ComponentRef<typeof View>>(null);
  const [sharing, setSharing] = useState(false);
  const [format, setFormat] = useState<Format>('post');
  const { ratio } = FORMATS[format];
  // The sheet keeps the post width so it doesn't jump when switching; the story preview is narrower.
  const fit = (r: number) => Math.min(window.width - spacing.xl * 2, (window.height * 0.58) / r, 400);
  const sheetWidth = fit(FORMATS.post.ratio);
  const previewWidth = fit(ratio);
  const scale = previewWidth / BASE_WIDTH;

  // The story shows the whole day's progress (the Today card) for the day this dish was eaten.
  // Only your own dishes can be shared, so these are your meals; usually already cached from Today.
  const range = dayRange(startOfDay(new Date(post.eatenAt)));
  // Loaded as soon as the sheet opens, so switching to Story is instant.
  const wantDay = visible;
  const dayMeals = useListMeals(range, { query: { enabled: wantDay } });
  const dayIntakes = useListSupplementIntakes(range, { query: { enabled: wantDay } });
  const day =
    dayMeals.data && dayIntakes.data ? { meals: dayMeals.data.meals, intakes: dayIntakes.data.intakes } : null;
  const dayFailed = dayMeals.isError || dayIntakes.isError;

  const share = async () => {
    setSharing(true);
    try {
      if (!(await Sharing.isAvailableAsync())) {
        showAlert('Sharing isn’t available', 'This phone doesn’t offer a share sheet for images.');
        return;
      }
      const uri = await captureRef(cardRef, {
        format: 'png',
        quality: 1,
        result: 'tmpfile',
        width: EXPORT_WIDTH,
        height: Math.round(EXPORT_WIDTH * ratio),
      });
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: `Share ${post.name}` });
      track('card_shared', { has_photo: !!post.photo, format });
    } catch (e) {
      showAlert('Couldn’t make the picture', describeError(e));
    } finally {
      setSharing(false);
    }
  };

  const fullHeight = BASE_WIDTH * ratio;
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" accessibilityRole="button" />
        <View style={[styles.sheet, { width: sheetWidth + spacing.lg * 2 }]}>
          <View style={styles.formats} accessibilityRole="radiogroup" accessibilityLabel="Picture shape">
            {(Object.keys(FORMATS) as Format[]).map((f) => (
              <Chip
                key={f}
                label={FORMATS[f].label}
                selected={format === f}
                onPress={() => setFormat(f)}
                accessibilityLabel={`${FORMATS[f].label}: ${FORMATS[f].description}`}
              />
            ))}
          </View>
          <View style={styles.preview}>
            <View style={[styles.previewBox, { width: previewWidth, height: previewWidth * ratio }]}>
              <View
                style={{
                  position: 'absolute',
                  width: BASE_WIDTH,
                  height: fullHeight,
                  left: (previewWidth - BASE_WIDTH) / 2,
                  top: (previewWidth * ratio - fullHeight) / 2,
                  transform: [{ scale }],
                }}>
                {format === 'post' ? (
                  <PostCard ref={cardRef} post={post} />
                ) : (
                  <StoryCard ref={cardRef} post={post} day={day} dayFailed={dayFailed} />
                )}
              </View>
            </View>
          </View>
          <View style={styles.actions}>
            <View style={styles.flex}>
              <Button label="Close" variant="secondary" onPress={onClose} disabled={sharing} />
            </View>
            <View style={styles.flex}>
              <Button
                label="Share"
                icon="share"
                onPress={share}
                loading={sharing}
                disabled={format === 'story' && !day && !dayFailed}
              />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

type CardProps = { post: TavernPost; ref: Ref<ComponentRef<typeof View>> };

// These use React Native's own Image (not expo-image) so Android can draw them into a bitmap.

/**
 * The Tavern feed already downloaded these images with expo-image, which keeps them on disk.
 * React Native's Image can't read that cache by key, so ask expo-image for the file and load it
 * from disk: no second download. Falls back to the URL if it isn't cached (yet).
 * Returns undefined for the brief moment while it looks.
 */
function useCachedImageUri(url: string | null | undefined, cacheKey?: string) {
  const key = cacheKey ?? url ?? '';
  const [found, setFound] = useState<{ key: string; uri: string } | null>(null);
  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    CachedImage.getCachePathAsync(key)
      .catch(() => null)
      .then((path) => {
        if (cancelled) return;
        const uri = path ? (path.startsWith('/') ? `file://${path}` : path) : url;
        setFound({ key, uri });
      });
    return () => {
      cancelled = true;
    };
  }, [key, url]);
  return found?.key === key ? found.uri : undefined;
}

function DishPhoto({ post, style }: { post: TavernPost; style: StyleProp<ViewStyle> }) {
  const uri = useCachedImageUri(post.photo?.url, post.photo?.id);
  if (post.photo && !uri) return <View style={[styles.photo, style]} />;
  return post.photo && uri ? (
    <Image source={{ uri }} style={[styles.photo, style as object]} resizeMode="cover" fadeDuration={0} />
  ) : (
    <View style={[styles.photo, styles.noPhoto, style]}>
      <Sprite name="banana" scale={8} />
    </View>
  );
}

function CookTag({ post }: { post: TavernPost }) {
  const pictureUri = useCachedImageUri(post.cook.pictureUrl);
  return (
    <View style={styles.cook}>
      {post.cook.pictureUrl ? (
        pictureUri ? (
          <Image source={{ uri: pictureUri }} style={styles.cookPhoto} fadeDuration={0} />
        ) : (
          <View style={styles.cookPhoto} />
        )
      ) : (
        <View style={[styles.cookPhoto, styles.cookInitial, { backgroundColor: toneFor(post.cook.username) }]}>
          <PixelText size={10} bold color="onAccent">
            {post.cook.username.charAt(0).toUpperCase()}
          </PixelText>
        </View>
      )}
      <AppText variant="label" numberOfLines={1} style={styles.flexShrink}>
        @{post.cook.username}
      </AppText>
    </View>
  );
}

function Brand() {
  return (
    <View style={styles.brand}>
      <Sprite name="banana" scale={2} />
      <PixelText size={10} bold color="accent">
        POTATOES
      </PixelText>
    </View>
  );
}

function madeOfText(post: TavernPost) {
  const madeOf = post.items.map((i) => i.name).join(', ');
  return `${MEAL_TYPE_LABELS[post.mealType as MealType]}${madeOf && madeOf !== post.name ? ` · ${madeOf}` : ''}`;
}

/** 4:5: photo on top, dish and numbers below. */
function PostCard({ post, ref }: CardProps) {
  const kcal = post.totals.kcal > 0 ? `${formatNumber(post.totals.kcal)} kcal` : null;
  const star = qualityStar(post.totals);
  return (
    <View ref={ref} collapsable={false} style={[styles.card, styles.postCard]}>
      <DishPhoto post={post} style={styles.flex} />
      <View style={styles.info}>
        <View style={styles.titleRow}>
          <AppText variant="heading" numberOfLines={2} style={styles.flex}>
            {post.name}
          </AppText>
          <QualityStar totals={post.totals} />
        </View>
        <AppText variant="caption" color="textSecondary" numberOfLines={1}>
          {madeOfText(post)}
        </AppText>
        <View style={styles.numbers}>
          {kcal ? (
            <AppText variant="title" tabular>
              {kcal}
            </AppText>
          ) : null}
          <MacroLine grams={post.totals} />
          {star ? (
            <AppText variant="caption" color="textSecondary">
              {star.label}
            </AppText>
          ) : null}
        </View>
      </View>
      <View style={styles.footer}>
        <CookTag post={post} />
        <Brand />
      </View>
    </View>
  );
}

/**
 * 9:16: the dish on top and, below it, the day's progress against your goals (the same card
 * as on Today). Content stays clear of Instagram's profile bar (top) and reply box (bottom).
 */
function StoryCard({
  post,
  day,
  dayFailed,
  ref,
}: CardProps & { day: { meals: Meal[]; intakes: SupplementIntake[] } | null; dayFailed: boolean }) {
  const star = qualityStar(post.totals);
  const eatenAt = new Date(post.eatenAt);
  const kcal = post.totals.kcal > 0 ? `${formatNumber(post.totals.kcal)} kcal` : null;
  return (
    <View ref={ref} collapsable={false} style={[styles.card, styles.storyCard]}>
      {/* Edge to edge from the very top; Instagram's profile bar simply sits over the photo. */}
      <DishPhoto post={post} style={styles.storyPhoto} />

      <View style={styles.storyBody}>
        <View style={styles.info}>
          <View style={styles.titleRow}>
            <AppText variant="heading" numberOfLines={2} style={styles.flex}>
              {post.name}
            </AppText>
            <QualityStar totals={post.totals} />
          </View>
          <AppText variant="caption" color="textSecondary" numberOfLines={1}>
            {[MEAL_TYPE_LABELS[post.mealType as MealType], kcal, star?.label].filter(Boolean).join(' · ')}
          </AppText>
          <MacroLine grams={post.totals} />
        </View>

        {dayFailed ? null : (
          <View style={styles.dayBlock}>
            <AppText variant="caption" color="textSecondary">
              {isToday(eatenAt) ? 'My day so far' : `My day · ${formatDate(eatenAt, 'EEE d MMM')}`}
            </AppText>
            {day ? (
              <SummaryCard meals={day.meals} intakes={day.intakes} compact />
            ) : (
              <Skeleton height={112} rounded={radius.md} />
            )}
          </View>
        )}

        <View style={styles.footerRow}>
          <CookTag post={post} />
          <Brand />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(29,28,26,0.6)',
  },
  sheet: {
    padding: spacing.lg,
    gap: spacing.lg,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
  },
  formats: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  preview: {
    alignItems: 'center',
  },
  previewBox: {
    overflow: 'hidden',
    borderRadius: radius.md,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  card: {
    width: BASE_WIDTH,
    backgroundColor: colors.background,
  },
  postCard: {
    height: BASE_WIDTH * FORMATS.post.ratio,
    padding: spacing.md,
    gap: spacing.md,
  },
  storyCard: {
    height: BASE_WIDTH * FORMATS.story.ratio,
    // Instagram's reply box covers roughly the bottom 13% of a story; keep text above it.
    paddingBottom: 84,
    overflow: 'hidden',
  },
  storyBody: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    gap: spacing.sm,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  photo: {
    width: '100%',
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  // Full width, and all the height the text below doesn't need.
  storyPhoto: {
    flex: 1,
    minHeight: 200,
    borderRadius: 0,
  },
  noPhoto: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentSoft,
  },
  info: {
    gap: spacing.xs,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  numbers: {
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  dayBlock: {
    gap: spacing.xs,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  cook: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flexShrink: 1,
  },
  cookPhoto: {
    width: 24,
    height: 24,
    borderRadius: 4,
    backgroundColor: colors.surfaceMuted,
  },
  cookInitial: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  flex: {
    flex: 1,
  },
  flexShrink: {
    flexShrink: 1,
  },
});
