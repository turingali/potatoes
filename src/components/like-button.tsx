import { Image, Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  FadeInUp,
  FadeOutDown,
  FadeOutUp,
  interpolate,
  LayoutAnimationConfig,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import type { TavernPost } from '@/api/generated/model';
import { iconSize, spacing } from '@/constants/theme';
import { formatNumber } from '@/lib/meals';
import { useLikePost } from '@/lib/tavern';
import { themedStyles, useColors } from '@/lib/theme';

import { AppText } from './app-text';
import { Icon } from './icon';

/** A picture, because Android's icon font only has the outline. */
const HEART = require('@/assets/heart-fill.png');

function likesLabel(count: number) {
  return `${count} ${count === 1 ? 'like' : 'likes'}`;
}

/**
 * The heart and its like count, shown on every dish, 0 included. Others tap it to like the dish:
 * the heart fills red with a ring and a burst of dots, and the count rolls. On your own dish it
 * only shows how many likes it got.
 */
export function LikeButton({ post, compact }: { post: TavernPost; compact?: boolean }) {
  const styles = useStyles();
  const colors = useColors();
  const like = useLikePost(post.id);
  const reduceMotion = useReducedMotion();
  const heart = useSharedValue(1);
  const burst = useSharedValue(0);
  const beat = useAnimatedStyle(() => ({ transform: [{ scale: heart.get() }] }));
  const size = compact ? iconSize.md : iconSize.lg;
  const red = post.mine ? post.likeCount > 0 : post.liked;

  const press = () => {
    like.mutate({});
    if (reduceMotion) return;
    if (post.liked) {
      burst.set(0);
      heart.set(withSequence(withTiming(0.8, { duration: 80 }), withTiming(1, { duration: 120 })));
    } else {
      burst.set(0);
      burst.set(withTiming(1, { duration: 650, easing: Easing.out(Easing.quad) }));
      heart.set(0);
      heart.set(withDelay(120, withSpring(1, { damping: 9, stiffness: 260, mass: 0.6 })));
    }
  };

  const inside = (
    <>
      <View style={{ width: size, height: size }}>
        {post.mine ? null : <Burst progress={burst} size={size} />}
        <Animated.View style={beat}>
          {red ? (
            <Image source={HEART} style={{ width: size, height: size }} tintColor={colors.like} accessible={false} />
          ) : (
            <Icon name="heart" size={size} color="textSecondary" />
          )}
        </Animated.View>
      </View>
      <LayoutAnimationConfig skipEntering skipExiting>
        <View style={styles.count}>
          <Animated.View
            key={post.likeCount}
            entering={(post.liked ? FadeInDown : FadeInUp).duration(180)}
            exiting={(post.liked ? FadeOutUp : FadeOutDown).duration(140)}>
            <AppText variant="label" color={red ? 'like' : 'textSecondary'}>
              {formatNumber(post.likeCount)}
            </AppText>
          </Animated.View>
        </View>
      </LayoutAnimationConfig>
    </>
  );

  if (post.mine) {
    return (
      <View style={[styles.likes, compact && styles.compact]} accessible accessibilityLabel={likesLabel(post.likeCount)}>
        {inside}
      </View>
    );
  }
  return (
    <Pressable
      onPress={press}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityState={{ selected: post.liked }}
      accessibilityLabel={`Like ${post.name}`}
      accessibilityValue={{ text: likesLabel(post.likeCount) }}
      style={[styles.likes, compact && styles.compact]}>
      {inside}
    </Pressable>
  );
}

const DOTS = Array.from({ length: 7 }, (_, i) => (i / 7) * Math.PI * 2 - Math.PI / 2);
const DOT_COLORS = ['#F5C93A', '#D81B52', '#3F5BD9', '#749C34', '#D07A22', '#8FA2FF', '#FF6B94'];

/** A ring that opens up behind the heart, then dots flying out of it. */
function Burst({ progress, size }: { progress: SharedValue<number>; size: number }) {
  const styles = useStyles();
  const ring = useAnimatedStyle(() => {
    const p = progress.get();
    return {
      opacity: p > 0 && p < 0.55 ? 1 : 0,
      borderWidth: interpolate(p, [0, 0.2, 0.55], [size * 0.8, size * 0.5, 0], 'clamp'),
      transform: [{ scale: interpolate(p, [0, 0.45], [0.1, 1], 'clamp') }],
    };
  });
  const across = size * 1.7;
  const inset = (size - across) / 2;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Animated.View
        style={[styles.ring, { width: across, height: across, left: inset, top: inset, borderRadius: across / 2 }, ring]}
      />
      {DOTS.map((angle, i) => (
        <Dot key={angle} progress={progress} angle={angle} color={DOT_COLORS[i]} size={size} />
      ))}
    </View>
  );
}

function Dot({ progress, angle, color, size }: { progress: SharedValue<number>; angle: number; color: string; size: number }) {
  const styles = useStyles();
  const fly = useAnimatedStyle(() => {
    const p = progress.get();
    const reach = interpolate(p, [0.25, 1], [size * 0.6, size * 1.15], 'clamp');
    return {
      opacity: p < 0.25 ? 0 : interpolate(p, [0.25, 0.7, 1], [1, 1, 0], 'clamp'),
      transform: [
        { translateX: Math.cos(angle) * reach },
        { translateY: Math.sin(angle) * reach },
        { scale: interpolate(p, [0.25, 0.5, 1], [0.6, 1, 0.2], 'clamp') },
      ],
    };
  });
  return <Animated.View style={[styles.dot, { left: size / 2 - 2, top: size / 2 - 2, backgroundColor: color }, fly]} />;
}

const useStyles = themedStyles((colors) => ({
  likes: {
    minWidth: 44,
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: spacing.xs,
  },
  compact: {
    height: 32,
  },
  count: {
    minWidth: 9,
  },
  ring: {
    position: 'absolute',
    borderColor: colors.like,
  },
  dot: {
    position: 'absolute',
    width: 4,
    height: 4,
    borderRadius: 2,
  },
}));
