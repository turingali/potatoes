import { formatDistanceToNowStrict } from 'date-fns';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { describeError } from '@/api/client';
import type { TavernPost } from '@/api/generated/model';
import { radius, spacing } from '@/constants/theme';
import { formatNumber } from '@/lib/meals';
import { usePendingPhoto } from '@/lib/photo-uploads';
import { aboutPost, hasMacros, useRemovePost } from '@/lib/tavern';
import { themedStyles } from '@/lib/theme';

import { AppText } from './app-text';
import { CookBadge } from './cook-badge';
import { showAlert } from './dialog';
import { Icon } from './icon';
import { LikeButton } from './like-button';
import { MacroLine } from './macro-line';
import { photoSource } from './meal-photo';
import { PhotoPeek } from './photo-peek';
import { Sketch } from './hand-drawn';
import { QualityStar } from './quality-star';
import { ShareCardSheet } from './share-card/share-card-sheet';

type Props = {
  post: TavernPost;
  /** Called once your own dish is off the board. */
  onRemoved: () => void;
};

/** One dish in full. Your own can be shared or taken down here. */
export function TavernCard({ post, onRemoved }: Props) {
  const styles = useStyles();
  const router = useRouter();
  const [peeking, setPeeking] = useState(false);
  const [sharing, setSharing] = useState(false);
  const when = formatDistanceToNowStrict(new Date(post.sharedAt), { addSuffix: true });
  const about = aboutPost(post);
  const pending = usePendingPhoto(post.id)?.photo;
  const photo = pending
    ? { source: { uri: pending.uri }, width: pending.width, height: pending.height }
    : post.photo
      ? { source: photoSource(post.photo), width: post.photo.width, height: post.photo.height }
      : null;
  const kcal = post.totals.kcal > 0 ? `${formatNumber(post.totals.kcal)} kcal` : null;
  const ratio = photo?.width && photo.height ? photo.width / photo.height : 4 / 3;

  const openCook = () =>
    router.push({ pathname: '/cook/[username]', params: { username: post.cook.username } });

  return (
    <View style={styles.note}>
      <View style={styles.pin} importantForAccessibility="no-hide-descendants">
        <Sketch name="pin" size={30} />
      </View>

      {photo ? (
        <>
          <Pressable
            onPress={() => setPeeking(true)}
            accessibilityRole="imagebutton"
            accessibilityLabel={`Photo of ${post.name}. Opens it larger.`}>
            <Image
              source={photo.source}
              style={[styles.photo, { aspectRatio: Math.min(Math.max(ratio, 0.9), 1.6) }]}
              contentFit="cover"
              transition={150}
            />
          </Pressable>
          <PhotoPeek
            visible={peeking}
            onClose={() => setPeeking(false)}
            source={photo.source}
            width={photo.width}
            height={photo.height}
            title={post.name}
            subtitle={`@${post.cook.username}${kcal ? ` · ${kcal}` : ''}`}
          />
        </>
      ) : null}

      <View style={styles.body}>
        {!post.mine ? (
          <View style={styles.cookRow}>
            <Pressable
              onPress={openCook}
              hitSlop={6}
              accessibilityRole="link"
              accessibilityLabel={`Cook ${post.cook.username}. Opens their profile.`}
              style={({ pressed }) => [styles.cook, pressed && styles.pressed]}>
              <CookBadge username={post.cook.username} pictureUrl={post.cook.pictureUrl} size={28} />
              <AppText variant="label" numberOfLines={1} style={styles.flexShrink}>
                @{post.cook.username}
              </AppText>
            </Pressable>
            <AppText variant="caption" color="textSecondary">
              {when}
            </AppText>
          </View>
        ) : (
          <View style={styles.cookRow}>
            <AppText variant="caption" color="textSecondary">
              {post.tavernOnly ? 'Posted' : 'Pinned'} {when}
            </AppText>
            <RemoveButton post={post} onRemoved={onRemoved} />
          </View>
        )}

        <View style={styles.titleRow}>
          <AppText variant="heading" style={styles.flex}>
            {post.name}
          </AppText>
          <QualityStar totals={post.totals} />
        </View>

        {about ? (
          <AppText variant="caption" color="textSecondary">
            {about}
          </AppText>
        ) : null}

        <View style={styles.bottomRow}>
          <View style={styles.macros}>
            {kcal ? (
              <AppText variant="label" tabular>
                {kcal}
              </AppText>
            ) : null}
            {hasMacros(post.totals) ? <MacroLine grams={post.totals} /> : null}
          </View>
          <LikeButton post={post} />
          {post.mine ? (
            <Pressable
              onPress={() => setSharing(true)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={`Share ${post.name} as a picture`}
              style={({ pressed }) => [styles.shareButton, pressed && styles.shareButtonPressed]}>
              <Icon name="share" size={18} color="textSecondary" />
            </Pressable>
          ) : null}
        </View>
      </View>
      {post.mine ? <ShareCardSheet post={post} visible={sharing} onClose={() => setSharing(false)} /> : null}
    </View>
  );
}

/** Takes your dish off the board: deletes a posted dish, or unpins a logged meal. */
function RemoveButton({ post, onRemoved }: { post: TavernPost; onRemoved: () => void }) {
  const styles = useStyles();
  const remove = useRemovePost(post);
  const confirm = () =>
    showAlert(
      post.tavernOnly ? `Delete “${post.name}”?` : `Take “${post.name}” off the Tavern?`,
      post.tavernOnly ? 'Its photo and likes go too. You can’t undo this.' : 'The meal stays in your food log.',
      [
        { text: 'Keep it', style: 'cancel' },
        {
          text: post.tavernOnly ? 'Delete' : 'Take it off',
          style: 'destructive',
          onPress: () =>
            // Not mutate's callbacks: they're skipped once the dish is gone from the screen.
            void remove.mutateAsync().then(onRemoved, (e) => showAlert('That didn’t work', describeError(e))),
        },
      ],
    );
  return (
    <Pressable
      onPress={confirm}
      disabled={remove.isPending}
      hitSlop={12}
      accessibilityRole="button"
      accessibilityLabel={post.tavernOnly ? `Delete ${post.name}` : `Take ${post.name} off the Tavern`}
      style={({ pressed }) => (pressed || remove.isPending) && styles.pressed}>
      <Icon name="trash" size={18} color="textSecondary" />
    </Pressable>
  );
}

const useStyles = themedStyles((colors) => ({
  note: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingTop: spacing.md,
    // Soft paper shadow
    shadowColor: colors.shadow,
    shadowOpacity: 0.12,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  pin: {
    position: 'absolute',
    top: -14,
    alignSelf: 'center',
    zIndex: 1,
  },
  photo: {
    width: 'auto',
    marginHorizontal: spacing.md,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceMuted,
  },
  body: {
    padding: spacing.md,
    gap: spacing.sm,
  },
  cookRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  cook: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flexShrink: 1,
  },
  pressed: {
    opacity: 0.6,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
  },
  macros: {
    flex: 1,
    gap: spacing.xs,
  },
  shareButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceMuted,
  },
  shareButtonPressed: {
    backgroundColor: colors.border,
  },
  flex: {
    flex: 1,
  },
  flexShrink: {
    flexShrink: 1,
  },
}));
