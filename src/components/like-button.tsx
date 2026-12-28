import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';

import type { TavernPost } from '@/api/generated/model';
import { spacing } from '@/constants/theme';
import { formatNumber } from '@/lib/meals';
import { useLikePost } from '@/lib/tavern';
import { themedStyles } from '@/lib/theme';

import { AppText } from './app-text';
import { Icon } from './icon';

function likesLabel(count: number) {
  return `${count} ${count === 1 ? 'like' : 'likes'}`;
}

/**
 * The heart and its like count, shown on every dish, 0 included. Others tap it to like the dish;
 * on your own dish it only shows how many likes it got.
 */
export function LikeButton({ post, compact }: { post: TavernPost; compact?: boolean }) {
  const styles = useStyles();
  const like = useLikePost(post.id);
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const count = (
    <AppText variant="label" tabular color={post.liked ? 'accent' : 'textSecondary'}>
      {formatNumber(post.likeCount)}
    </AppText>
  );

  if (post.mine) {
    const hasLikes = post.likeCount > 0;
    return (
      <View style={[styles.likes, compact && styles.compact]} accessible accessibilityLabel={likesLabel(post.likeCount)}>
        <Icon name={hasLikes ? 'heartFill' : 'heart'} size={16} color={hasLikes ? 'accent' : 'textSecondary'} />
        {count}
      </View>
    );
  }
  return (
    <Pressable
      onPress={() => {
        like.mutate({});
        if (!reduceMotion) scale.set(withSequence(withTiming(1.35, { duration: 120 }), withTiming(1, { duration: 180 })));
      }}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityState={{ selected: post.liked }}
      accessibilityLabel={`Like ${post.name}`}
      accessibilityValue={{ text: likesLabel(post.likeCount) }}
      style={({ pressed }) => [
        styles.button,
        compact && styles.compact,
        compact && styles.compactButton,
        post.liked && styles.liked,
        pressed && styles.pressed,
      ]}>
      <Animated.View style={pop}>
        <Icon
          name={post.liked ? 'heartFill' : 'heart'}
          size={compact ? 16 : 18}
          color={post.liked ? 'accent' : 'textSecondary'}
        />
      </Animated.View>
      {count}
    </Pressable>
  );
}

const useStyles = themedStyles((colors) => ({
  likes: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    height: 40,
  },
  button: {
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
  compact: {
    height: 32,
  },
  compactButton: {
    paddingHorizontal: spacing.sm,
  },
  liked: {
    backgroundColor: colors.accentSoft,
  },
  pressed: {
    backgroundColor: colors.border,
  },
}));
