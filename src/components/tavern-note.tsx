import { format } from 'date-fns';
import { Image } from 'expo-image';
import { Image as PixelImage, Pressable, View } from 'react-native';

import type { TavernPost } from '@/api/generated/model';
import { faded, radius, spacing } from '@/constants/theme';
import { FOOD_SPRITES } from '@/lib/food-sprites';
import { mealSprite } from '@/lib/meal-sprite';
import { useRouter } from '@/lib/navigation';
import { usePendingPhoto } from '@/lib/photo-uploads';
import { themedStyles } from '@/lib/theme';

import { AppText } from './app-text';
import { HandText } from './hand-drawn';
import { LikeButton } from './like-button';
import { photoSource } from './meal-photo';

/** Photo shapes, so the board isn't a strict grid. */
const RATIOS = [1, 0.88, 0.94];

type Props = {
  post: TavernPost;
  index: number;
  /** Off where every dish is the same cook's: the day it was posted shows instead. */
  showCook: boolean;
  onOpen: () => void;
};

/** What's written on a dish's note: its photo, name, cook and likes. Tapping it opens the dish. */
export function TavernNote({ post, index, showCook, onOpen }: Props) {
  const styles = useStyles();
  const router = useRouter();
  const pending = usePendingPhoto(post.id)?.photo;
  const photo = pending ? { uri: pending.uri } : post.photo ? photoSource(post.photo) : null;
  const shape = { aspectRatio: RATIOS[index % RATIOS.length] };

  return (
    <>
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={`${post.name}, by ${post.cook.username}. Opens the dish.`}
        style={({ pressed }) => pressed && styles.pressed}>
        {photo ? (
          <Image source={photo} style={[styles.photo, shape]} contentFit="cover" transition={150} />
        ) : (
          <View style={[styles.photo, styles.noPhoto, shape]}>
            <PixelImage
              source={{ uri: FOOD_SPRITES[mealSprite(post.name, post.items.map((i) => i.name))] }}
              style={styles.food}
              fadeDuration={0}
              accessible={false}
            />
          </View>
        )}
        <HandText size={23} numberOfLines={2} style={styles.name}>
          {post.name}
        </HandText>
      </Pressable>
      <View style={styles.row}>
        {showCook ? (
          <Pressable
            onPress={() => router.push({ pathname: '/cook/[username]', params: { username: post.cook.username } })}
            hitSlop={8}
            accessibilityRole="link"
            accessibilityLabel={`Cook ${post.cook.username}. Opens their profile.`}
            style={({ pressed }) => [styles.cook, pressed && styles.pressed]}>
            <AppText variant="caption" color="textSecondary" numberOfLines={1}>
              @{post.cook.username}
            </AppText>
          </Pressable>
        ) : (
          <AppText variant="caption" color="textSecondary" numberOfLines={1} style={styles.cook}>
            {format(new Date(post.sharedAt), 'd MMM')}
          </AppText>
        )}
        <LikeButton post={post} compact />
      </View>
    </>
  );
}

/** A note whose dish is still loading. It takes the same room as a dish with a one-line name. */
export function BlankNote({ index }: { index: number }) {
  const styles = useStyles();
  return (
    <View accessible accessibilityLabel="Loading a dish">
      <View style={[styles.photo, { aspectRatio: RATIOS[index % RATIOS.length] }]} />
      <View style={styles.name}>
        <HandText size={23}> </HandText>
        <View style={[styles.blankLine, styles.blankName]} />
      </View>
      <View style={styles.blankRow}>
        <View style={[styles.blankLine, { width: '40%' }]} />
      </View>
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
  photo: {
    width: '100%',
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceMuted,
  },
  noPhoto: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  food: {
    width: 72,
    height: 72,
  },
  name: {
    marginTop: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  cook: {
    flex: 1,
  },
  blankName: {
    position: 'absolute',
    top: '50%',
    width: '72%',
    marginTop: -5,
  },
  blankRow: {
    height: 32,
    marginTop: spacing.xs,
    justifyContent: 'center',
  },
  blankLine: {
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.surfaceMuted,
  },
  pressed: {
    opacity: faded.pressed,
  },
}));
