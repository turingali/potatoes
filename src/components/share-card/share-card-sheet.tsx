import { startOfDay } from 'date-fns';
import * as Sharing from 'expo-sharing';
import { useRef, useState, type ComponentRef } from 'react';
import { Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { describeError } from '@/api/client';
import { useListMeals, useListSupplementIntakes } from '@/api/generated/endpoints';
import type { TavernPost } from '@/api/generated/model';
import { Button } from '@/components/button';
import { Chip } from '@/components/chip';
import { showAlert } from '@/components/dialog';
import { radius, spacing } from '@/constants/theme';
import { track } from '@/lib/analytics';
import { dayRange } from '@/lib/meals';
import { ThemeContext, themedStyles } from '@/lib/theme';

import { BASE_WIDTH, FORMATS, type Format } from './formats';
import { PostCard, StoryCard } from './share-cards';

const EXPORT_WIDTH = 1080;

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
  const styles = useStyles();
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
  const wantDay = visible && !post.tavernOnly;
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
                {/* Shared pictures always wear the day look, whatever theme the phone is on. */}
                <ThemeContext value="day">
                  {format === 'post' ? (
                    <PostCard ref={cardRef} post={post} />
                  ) : (
                    <StoryCard ref={cardRef} post={post} day={day} dayFailed={dayFailed} />
                  )}
                </ThemeContext>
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
                disabled={format === 'story' && wantDay && !day && !dayFailed}
              />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const useStyles = themedStyles((colors) => ({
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
  flex: {
    flex: 1,
  },
}));
