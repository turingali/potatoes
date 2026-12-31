import { format } from 'date-fns';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Pressable, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Chip } from '@/components/chip';
import { showAlert } from '@/components/dialog';
import { FoodWall } from '@/components/food-wall';
import { GentleError } from '@/components/gentle-error';
import { HandText } from '@/components/hand-drawn';
import { RoundButton } from '@/components/round-button';
import { AddWallFood, WallFoodSheet } from '@/components/wall-food-sheet';
import { MissedFoodSheet } from '@/components/missed-food-sheet';
import { BAR_TITLE, faded, size, spacing } from '@/constants/theme';
import { agreeToChecks, canAddSticker, canDrawWall, canFindFood, finishRemoval, lookForFood, moveFood, setNotFood, tidyPile, useFoodWall, type Timings, type Wall, type WallFood } from '@/lib/food-wall';
import { askForGallery, galleryAccess, type GalleryAccess } from '@/lib/gallery-access';
import { formatNumber } from '@/lib/meals';
import { useRouter } from '@/lib/navigation';
import { canShareTo } from '@/lib/share-to';
import { themedStyles } from '@/lib/theme';
import type { WallShape } from '@/lib/wall-layout';

const SHAPES: { key: WallShape; label: string }[] = [
  { key: 'pile', label: 'Pile' },
  { key: 'banana', label: 'Banana' },
  { key: 'heart', label: 'Heart' },
  { key: 'mug', label: 'Mug' },
];

const things = (n: number, one: string) => `${formatNumber(n)} ${one}${n === 1 ? '' : 's'}`;

function duration(ms: number) {
  const seconds = Math.round(ms / 1000);
  if (seconds < 1) return `${Math.round(ms)} ms`;
  return seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
}

/** All the food in the phone's gallery, cut out, on one wall. */
export default function FoodWallScreen() {
  const styles = useStyles();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const wall = useFoodWall();
  /** Undefined until the phone answers. */
  const [access, setAccess] = useState<GalleryAccess | undefined>(canFindFood ? undefined : 'none');
  const [shape, setShape] = useState<WallShape>('pile');
  const [open, setOpen] = useState<WallFood | null>(null);
  const [removed, setRemoved] = useState<WallFood | null>(null);
  const [review, setReview] = useState(false);
  const [adding, setAdding] = useState(false);
  const picking = useRef(false);
  const closeAdd = useCallback(() => {
    picking.current = false;
    setAdding(false);
  }, []);
  useEffect(() => () => {
    if (removed) finishRemoval(removed);
  }, [removed]);

  const allowed = (access === 'all' || access === 'some') && !wall.mustAgree;
  // Also after coming back, from the phone's settings or from taking a photo.
  useEffect(() => {
    if (!canFindFood) return;
    const look = async () => {
      const now = await galleryAccess();
      setAccess(now);
      if (picking.current) return;
      if (now === 'all' || now === 'some') void lookForFood();
      else setReview(false);
    };
    void look();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void look();
    });
    return () => subscription.remove();
  }, []);

  const ask = async () => {
    const answer = await askForGallery();
    setAccess(answer);
    // Picking more photos leaves the answer the same, so it's looked through from here.
    if (answer === 'all' || answer === 'some') void lookForFood(true);
    if (answer === 'blocked') {
      showAlert('Allow photos in settings', 'Your phone won’t let Potatoes ask again. In settings, open Permissions, then Photos and videos.', [
        { text: 'Not now', style: 'cancel' },
        { text: 'Open settings', onPress: () => void Linking.openSettings() },
      ]);
    }
  };

  const agree = async () => {
    if (canFindFood) agreeToChecks();
    await ask();
  };

  const openFood = useCallback((food: WallFood) => setOpen(food), []);
  const resting = wall.step === 'resting';

  return (
    <GestureHandlerRootView style={[styles.page, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <View style={styles.header}>
        <HandText size={BAR_TITLE} accessibilityRole="header" style={styles.title} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.3}>
          {allowed ? 'Everything you ate' : ''}
        </HandText>
        {allowed && canShareTo && canDrawWall && resting && wall.foods.length > 0 ? (
          <RoundButton icon="share" label="Share your wall" onPress={() => router.push({ pathname: '/share-wall', params: { shape } })} />
        ) : null}
        <RoundButton icon="close" label="Close" onPress={() => router.back()} />
      </View>

      {access === undefined ? null : !allowed ? (
        <Ask onAsk={() => void agree()} />
      ) : resting && wall.foods.length === 0 && !wall.problem ? (
        <View style={styles.center}>
          <GentleError
            plain
            title={wall.nextLook && wall.unasked ? 'That’s it for this month' : wall.left ? 'Nothing for the wall yet' : 'No food photos yet'}
            body={wall.nextLook && wall.unasked ? `You can look for food again from ${format(wall.nextLook, 'd MMMM')}.` : wall.left ? `Found ${things(wall.left, 'food photo')}, but none could be cut out.` : access === 'some' ? 'There’s no food in the photos you picked.' : 'Take a photo of what you eat and it shows up here.'}
          />
        </View>
      ) : (
        <FoodWall foods={wall.foods} shape={shape} growing={!resting} onOpen={openFood} onMove={moveFood} />
      )}

      {allowed ? (
        <View style={styles.footer}>
          <Status wall={wall} limited={access === 'some'} onRetry={() => void lookForFood()} />
          <View style={styles.shapes}>
            {canAddSticker ? (
              <Button compact variant="secondary" icon="add" label="Add missed food" onPress={() => {
                picking.current = true;
                setAdding(true);
              }} />
            ) : null}
            {resting && wall.canAddPhotos && wall.unsure.length > 0 ? (
              <Button compact variant="ghost" label={`Review ${wall.unsure.length}`} onPress={() => setReview(true)} />
            ) : null}
          </View>
          {removed ? (
            <Button
              compact
              variant="ghost"
              label="Put it back"
              onPress={() => {
                setNotFood(removed, false);
                setRemoved(null);
              }}
            />
          ) : null}
          {resting && wall.foods.length > 0 ? (
            <View style={styles.shapes}>
              {SHAPES.map(({ key, label }) => (
                <Chip key={key} label={label} selected={key === shape} onPress={() => (key === 'pile' && shape === 'pile' ? tidyPile() : setShape(key))} />
              ))}
            </View>
          ) : null}
          {resting && access === 'some' && wall.canAddPhotos ? <Button compact variant="ghost" label="Choose more photos" onPress={() => void ask()} /> : null}
        </View>
      ) : null}

      {adding ? <AddWallFood onClose={closeAdd} /> : null}
      {review && allowed && resting && wall.canAddPhotos && wall.unsure.length > 0 ? (
        <MissedFoodSheet photos={wall.unsure} onClose={() => setReview(false)} />
      ) : null}
      {open ? (
        <WallFoodSheet
          food={open}
          onClose={() => setOpen(null)}
          onNotFood={() => {
            setNotFood(open, true);
            setRemoved(open);
            setOpen(null);
          }}
        />
      ) : null}
    </GestureHandlerRootView>
  );
}

function Ask({ onAsk }: { onAsk: () => void }) {
  const styles = useStyles();
  return (
    <View style={[styles.center, styles.ask]}>
      <HandText size={44} accessibilityRole="header" style={styles.words} maxFontSizeMultiplier={1.2}>
        See everything you ate
      </HandText>
      <AppText variant="body" color="textSecondary" style={styles.words}>
        {canFindFood
          ? 'Potatoes looks through your camera photos for food and cuts it out. Small copies of the cut-outs go through our server to OpenAI to check they’re food. We don’t keep them, but OpenAI may for up to 30 days. Whole photos stay on your phone unless you separately choose to send a small copy for review. You can do this once a month.'
          : 'This needs the newest Potatoes app for Android.'}
      </AppText>
      {canFindFood ? <Button floating label="Find my food" onPress={onAsk} /> : null}
    </View>
  );
}

/** What the phone is doing, then what it found and how long that took. */
function Status({ wall, limited, onRetry }: { wall: Wall; limited: boolean; onRetry: () => void }) {
  const styles = useStyles();
  const { step, done, total, problem, timings, foods, photos } = wall;
  if (step !== 'resting') {
    const doing =
      step === 'finding'
        ? total === 0 ? 'Looking…' : `Looking… ${formatNumber(done)} of ${formatNumber(total)}`
        : step === 'cutting'
          ? `Cutting out… ${formatNumber(done)} of ${formatNumber(total)}`
          : step === 'asking'
            ? `Checking… ${formatNumber(done)} of ${formatNumber(total)}`
            : 'Google Play is fetching the cutting tool…';
    return (
      <AppText variant="body" color="textSecondary" style={styles.words} accessibilityLiveRegion="none">
        {doing}
      </AppText>
    );
  }
  if (problem) {
    const messages = {
      review: 'Couldn’t finish the extra check. Review the remaining photos to send them again.',
      reviewLimit: 'That’s all the food checks for today. Come back tomorrow to review the remaining photos.',
      finding: 'Couldn’t look through all your photos.',
      limit: 'That’s all the food checks for today. Try again tomorrow.',
      asking: `Couldn’t check ${things(wall.unasked, 'new cut-out')}. Try again in a moment.`,
      cutting: 'Couldn’t cut your food out. Google Play may still be fetching the cutting tool.',
    };
    return (
      <>
        <AppText variant="body" color="textSecondary" style={styles.words}>
          {messages[problem]}
        </AppText>
        {problem !== 'review' && problem !== 'reviewLimit' ? <Button compact variant="ghost" label="Try again" onPress={onRetry} /> : null}
      </>
    );
  }
  if (foods.length === 0 && !wall.gallery) return null;
  const checked = photos - (wall.gallery?.unchecked ?? 0);
  return (
    <Pressable
      disabled={!timings && !wall.gallery}
      onPress={() => showAlert('Photo scan', scanDetails(wall, limited))}
      accessibilityRole="button"
      accessibilityHint="Shows which photos were checked and how long it took"
      style={({ pressed }) => [styles.status, pressed && styles.pressed]}>
      <AppText variant="row" style={styles.words}>
        {things(foods.length, 'food')} · {things(checked, 'photo')} checked
      </AppText>
      {wall.nextLook || timings ? (
        <AppText variant="caption" color="textSecondary" style={styles.words}>
          {wall.nextLook ? `You can look for new food from ${format(wall.nextLook, 'd MMMM')}` : `Found in ${duration(timings!.findMs)}, all cut out by ${duration(timings!.allMs)}`}
        </AppText>
      ) : null}
    </Pressable>
  );
}

function scanDetails({ gallery, photos, timings, left, notFood, again, unasked }: Wall, limited: boolean) {
  const lines: string[] = [];
  if (gallery) {
    const { screenshots, others, unchecked } = gallery;
    lines.push(`Checked: ${things(photos - unchecked, 'photo')}, including earlier scans.`);
    if (limited) lines.push('Only the photos you selected are checked.');
    else if (others === undefined) lines.push(`Skipped: ${things(screenshots, 'screenshot')}.`);
    else lines.push(`Only photos taken with your camera are checked. Skipped: ${things(others, 'other image')}, like screenshots, downloads and WhatsApp photos.`);
    if (unchecked) lines.push(`Not checked yet: ${things(unchecked, 'photo')}. We’ll try again next time.`);
  }
  if (left) lines.push(`Couldn’t cut out ${things(left, 'food photo')}.`);
  if (notFood) lines.push(`Left out: ${things(notFood, 'cut-out')} that didn’t look like food, or had someone in them.`);
  if (again) lines.push(`Left out: ${things(again, 'photo')} of food that’s already on the wall.`);
  if (unasked) lines.push(`Not checked yet: ${things(unasked, 'cut-out')}.`);
  if (timings) lines.push(timingsInWords(timings));
  return lines.join('\n\n');
}

function timingsInWords(t: Timings) {
  const each = (ms: number, n: number) => `${Math.round(ms / Math.max(n, 1))} ms`;
  return [
    `Finding: ${things(t.photos, 'photo')} in ${duration(t.findMs)}, or ${each(t.findMs, t.photos)} a photo. Several go at once: one takes ${each(t.openMs, t.photos)} to open and ${each(t.lookMs, t.photos)} to check.`,
    `Cutting: ${things(t.cuts, 'food')}, the last one done ${duration(t.allMs)} after the start. One takes ${each(t.cutMs, t.cuts)}.`,
  ].join('\n\n');
}

const useStyles = themedStyles((colors) => ({
  page: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.lg,
  },
  title: {
    flex: 1,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
  },
  ask: {
    alignItems: 'center',
    gap: spacing.lg,
    paddingHorizontal: spacing.xxl,
    // The middle of the page, not of what's under the close button.
    paddingBottom: size.compact + spacing.xxl,
  },
  words: {
    textAlign: 'center',
  },
  footer: {
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.lg,
    // Less than the page's edge, so the four shapes fit in one row on a small phone.
    paddingHorizontal: spacing.sm,
  },
  status: {
    minHeight: size.control,
    justifyContent: 'center',
  },
  pressed: {
    opacity: faded.pressed,
  },
  shapes: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.sm,
  },
}));
