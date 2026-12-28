import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { iconSize, radius, spacing } from '@/constants/theme';
import { themedStyles, useColors } from '@/lib/theme';

import { AppText } from './app-text';
import { Burst } from './burst';
import { Icon } from './icon';

const SIZE = 56;
const SHOWN_MS = 1700;

/**
 * A small moment when something is finished: a dot pops, sparks fly and a tick is drawn, then it
 * all leaves by itself. Taps go through it. With Reduce Motion it only fades.
 */
export function DoneTick({ label, onGone }: { label: string; onGone: () => void }) {
  const styles = useStyles();
  const colors = useColors();
  const still = useReducedMotion();
  const pop = useSharedValue(still ? 1 : 0);
  const burst = useSharedValue(0);
  const drawn = useSharedValue(still ? 1 : 0);

  useEffect(() => {
    if (!still) {
      pop.set(withSpring(1, { damping: 11, stiffness: 240, mass: 0.7 }));
      burst.set(withDelay(60, withTiming(1, { duration: 700, easing: Easing.out(Easing.quad) })));
      drawn.set(withDelay(220, withTiming(1, { duration: 220 })));
    }
    const timer = setTimeout(onGone, SHOWN_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- plays once
  }, []);

  const dot = useAnimatedStyle(() => ({ transform: [{ scale: pop.get() }] }));
  // Uncovers the tick from the left, the way you'd draw it.
  const tick = useAnimatedStyle(() => ({ width: interpolate(drawn.get(), [0, 1], [0, iconSize.lg]) }));

  return (
    <Animated.View entering={FadeIn.duration(120)} exiting={FadeOut.duration(220)} style={styles.place} pointerEvents="none">
      <View style={styles.pill} accessible accessibilityRole="alert" accessibilityLabel={label}>
        <View style={styles.dotBox}>
          <Burst progress={burst} size={SIZE} color={colors.accentFill} />
          <Animated.View style={[styles.dot, dot]}>
            <View style={styles.tickBox}>
              <Animated.View style={[styles.tick, tick]}>
                <Icon name="check" size={iconSize.lg} color="onAccent" />
              </Animated.View>
            </View>
          </Animated.View>
        </View>
        <AppText variant="row">{label}</AppText>
      </View>
    </Animated.View>
  );
}

const useStyles = themedStyles((colors) => ({
  place: {
    position: 'absolute',
    top: spacing.xxl,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  pill: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xxl,
    paddingTop: spacing.xl,
    paddingBottom: spacing.lg,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
    boxShadow: `0 8px 28px ${colors.scrim}`,
  },
  dotBox: {
    width: SIZE,
    height: SIZE,
  },
  dot: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentFill,
  },
  tickBox: {
    width: iconSize.lg,
    height: iconSize.lg,
  },
  tick: {
    height: iconSize.lg,
    overflow: 'hidden',
  },
}));
