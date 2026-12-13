import * as Sharing from 'expo-sharing';
import { useRef, useState, type ComponentRef, type Ref } from 'react';
import { Image, Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { describeError } from '@/api/client';
import type { TavernPost } from '@/api/generated/model';
import { colors, radius, spacing } from '@/constants/theme';
import { track } from '@/lib/analytics';
import { formatNumber, MEAL_TYPE_LABELS, type MealType } from '@/lib/meals';
import { qualityStar } from '@/lib/tavern';

import { AppText } from './app-text';
import { Button } from './button';
import { Chip } from './chip';
import { toneFor } from './cook-badge';
import { showAlert } from './dialog';
import { MacroLine } from './macro-line';
import { PixelText, Sprite } from './pixel';
import { QualityStar } from './quality-star';

/** Shared pictures are 1080 px wide; the height depends on the format. */
const EXPORT_WIDTH = 1080;

type Format = 'post' | 'story';

const FORMATS: Record<Format, { label: string; hint: string; ratio: number }> = {
  // 1080 × 1350: Instagram feed, WhatsApp, X.
  post: { label: 'Post', hint: '4:5', ratio: 5 / 4 },
  // 1080 × 1920: Instagram and WhatsApp stories.
  story: { label: 'Story', hint: '9:16', ratio: 16 / 9 },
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
  // Fit the preview on screen (the shared file is always full size). The sheet keeps the
  // post width so it doesn't jump when switching; the taller story preview is narrower.
  const fit = (r: number) => Math.min(window.width - spacing.xl * 2, (window.height * 0.58) / r, 400);
  const sheetWidth = fit(FORMATS.post.ratio);
  const width = fit(ratio);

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

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" accessibilityRole="button" />
        <View style={[styles.sheet, { width: sheetWidth + spacing.lg * 2 }]}>
          <View style={styles.formats} accessibilityRole="radiogroup" accessibilityLabel="Picture size">
            {(Object.keys(FORMATS) as Format[]).map((f) => (
              <Chip
                key={f}
                label={`${FORMATS[f].label} · ${FORMATS[f].hint}`}
                selected={format === f}
                onPress={() => setFormat(f)}
                accessibilityLabel={`${FORMATS[f].label}, ${FORMATS[f].hint}`}
              />
            ))}
          </View>
          <View style={styles.preview}>
            <ShareCard ref={cardRef} post={post} width={width} format={format} />
          </View>
          <View style={styles.actions}>
            <View style={styles.flex}>
              <Button label="Close" variant="secondary" onPress={onClose} disabled={sharing} />
            </View>
            <View style={styles.flex}>
              <Button label="Share" icon="share" onPress={share} loading={sharing} />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

/**
 * The picture itself. Uses React Native's own Image (not expo-image) so Android can draw it
 * into a bitmap when it's captured.
 */
function ShareCard({
  post,
  width,
  format,
  ref,
}: {
  post: TavernPost;
  width: number;
  format: Format;
  ref: Ref<ComponentRef<typeof View>>;
}) {
  const height = width * FORMATS[format].ratio;
  // Stories: keep the content clear of Instagram's profile bar (top) and reply box (bottom).
  const storyPadding = format === 'story' ? { paddingTop: height * 0.11, paddingBottom: height * 0.13 } : null;
  const kcal = post.totals.kcal > 0 ? `${formatNumber(post.totals.kcal)} kcal` : null;
  const madeOf = post.items.map((i) => i.name).join(', ');
  const star = qualityStar(post.totals);

  return (
    <View ref={ref} collapsable={false} style={[styles.card, { width, height }, storyPadding]}>
      {post.photo ? (
        <Image source={{ uri: post.photo.url }} style={styles.photo} resizeMode="cover" accessibilityIgnoresInvertColors />
      ) : (
        <View style={[styles.photo, styles.noPhoto]}>
          <Sprite name="banana" scale={8} />
        </View>
      )}

      <View style={styles.info}>
        <View style={styles.titleRow}>
          <AppText variant="heading" numberOfLines={2} style={styles.flex}>
            {post.name}
          </AppText>
          <QualityStar totals={post.totals} />
        </View>
        <AppText variant="caption" color="textSecondary" numberOfLines={1}>
          {MEAL_TYPE_LABELS[post.mealType as MealType]}
          {madeOf && madeOf !== post.name ? ` · ${madeOf}` : ''}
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
        <View style={styles.cook}>
          {post.cook.pictureUrl ? (
            <Image source={{ uri: post.cook.pictureUrl }} style={styles.cookPhoto} />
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
        <View style={styles.brand}>
          <Sprite name="banana" scale={2} />
          <PixelText size={10} bold color="accent">
            POTATOES
          </PixelText>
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
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  card: {
    padding: spacing.md,
    gap: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.background,
    overflow: 'hidden',
  },
  photo: {
    flex: 1,
    width: '100%',
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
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
