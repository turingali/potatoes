import { formatDistanceToNowStrict } from 'date-fns';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { TavernPost } from '@/api/generated/model';
import { colors, radius, spacing } from '@/constants/theme';
import { formatNumber, MEAL_TYPE_LABELS, type MealType } from '@/lib/meals';
import { useLikePost } from '@/lib/tavern';

import { AppText } from './app-text';
import { CookBadge } from './cook-badge';
import { Icon } from './icon';
import { MacroLine } from './macro-line';
import { photoSource } from './meal-photo';
import { PhotoPeek } from './photo-peek';
import { Sprite } from './pixel';
import { QualityStar } from './quality-star';
import { ShareCardSheet } from './share-card/share-card-sheet';

// Notes pinned to the board, each at a slightly different angle.
const TILTS = ['-0.6deg', '0.4deg', '-0.2deg', '0.7deg'];

type Props = {
  post: TavernPost;
  index: number;
  /** Hide the cook row on the cook's own profile. */
  showCook?: boolean;
};

/** One pinned dish on the Tavern board. */
export function TavernCard({ post, index, showCook = true }: Props) {
  const router = useRouter();
  const [peeking, setPeeking] = useState(false);
  const [sharing, setSharing] = useState(false);
  const when = formatDistanceToNowStrict(new Date(post.sharedAt), { addSuffix: true });
  const madeOf = post.items.map((i) => i.name).join(', ');
  const kcal = post.totals.kcal > 0 ? `${formatNumber(post.totals.kcal)} kcal` : null;
  const ratio = post.photo?.width && post.photo.height ? post.photo.width / post.photo.height : 4 / 3;

  const openCook = () =>
    router.push({ pathname: '/cook/[username]', params: { username: post.cook.username } });

  return (
    <View style={[styles.note, { transform: [{ rotate: TILTS[index % TILTS.length] }] }]}>
      <View style={styles.pin} importantForAccessibility="no-hide-descendants">
        <Sprite name="pin" scale={3} />
      </View>

      {post.photo ? (
        <>
          <Pressable
            onPress={() => setPeeking(true)}
            accessibilityRole="imagebutton"
            accessibilityLabel={`Photo of ${post.name}. Opens it larger.`}>
            <Image
              source={photoSource(post.photo)}
              style={[styles.photo, { aspectRatio: Math.min(Math.max(ratio, 0.9), 1.6) }]}
              contentFit="cover"
              transition={150}
            />
          </Pressable>
          <PhotoPeek
            visible={peeking}
            onClose={() => setPeeking(false)}
            source={photoSource(post.photo)}
            width={post.photo.width}
            height={post.photo.height}
            title={post.name}
            subtitle={`@${post.cook.username}${kcal ? ` · ${kcal}` : ''}`}
          />
        </>
      ) : null}

      <View style={styles.body}>
        {showCook ? (
          <View style={styles.cookRow}>
            <Pressable
              onPress={openCook}
              hitSlop={6}
              accessibilityRole="link"
              accessibilityLabel={`Cook ${post.cook.username}${post.mine ? ', you' : ''}. Opens their profile.`}
              style={({ pressed }) => [styles.cook, pressed && styles.pressed]}>
              <CookBadge username={post.cook.username} pictureUrl={post.cook.pictureUrl} size={28} />
              <AppText variant="label" numberOfLines={1} style={styles.flexShrink}>
                @{post.cook.username}
                {post.mine ? ' (you)' : ''}
              </AppText>
            </Pressable>
            <AppText variant="caption" color="textSecondary">
              {when}
            </AppText>
          </View>
        ) : (
          <AppText variant="caption" color="textSecondary">
            Pinned {when}
          </AppText>
        )}

        <View style={styles.titleRow}>
          <AppText variant="heading" numberOfLines={2} style={styles.flex}>
            {post.name}
          </AppText>
          <QualityStar totals={post.totals} />
        </View>

        <AppText variant="caption" color="textSecondary" numberOfLines={2}>
          {MEAL_TYPE_LABELS[post.mealType as MealType]}
          {madeOf && madeOf !== post.name ? ` · ${madeOf}` : ''}
        </AppText>

        <View style={styles.bottomRow}>
          <View style={styles.macros}>
            {kcal ? (
              <AppText variant="label" tabular>
                {kcal}
              </AppText>
            ) : null}
            <MacroLine grams={post.totals} />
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

function likesLabel(count: number) {
  return `${count} ${count === 1 ? 'like' : 'likes'}`;
}

/** A heart others tap to like the dish. On your own dish it only shows how many likes it got. */
function LikeButton({ post }: { post: TavernPost }) {
  const like = useLikePost();
  const count = post.likeCount > 0 ? (
    <AppText variant="label" tabular color={post.liked ? 'danger' : 'textSecondary'}>
      {formatNumber(post.likeCount)}
    </AppText>
  ) : null;

  if (post.mine) {
    if (!post.likeCount) return null;
    return (
      <View style={styles.likes} accessibilityLabel={likesLabel(post.likeCount)}>
        <Icon name="heartFill" size={16} color="danger" />
        {count}
      </View>
    );
  }
  return (
    <Pressable
      onPress={() =>
        like.mutate({ postId: post.id, liked: !post.liked, before: { liked: post.liked, likeCount: post.likeCount } })
      }
      hitSlop={8}
      accessibilityRole="button"
      accessibilityState={{ selected: post.liked }}
      accessibilityLabel={`Like ${post.name}`}
      accessibilityValue={{ text: likesLabel(post.likeCount) }}
      style={({ pressed }) => [
        styles.likeButton,
        post.liked && styles.likeButtonLiked,
        pressed && styles.shareButtonPressed,
      ]}>
      <Icon name={post.liked ? 'heartFill' : 'heart'} size={18} color={post.liked ? 'danger' : 'textSecondary'} />
      {count}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  note: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingTop: spacing.md,
    // Soft paper shadow
    shadowColor: '#5A4320',
    shadowOpacity: 0.12,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  pin: {
    position: 'absolute',
    top: -9,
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
  likes: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    height: 40,
  },
  likeButton: {
    minWidth: 40,
    height: 40,
    borderRadius: 20,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    backgroundColor: colors.surfaceMuted,
  },
  likeButtonLiked: {
    backgroundColor: colors.dangerSoft,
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
});
