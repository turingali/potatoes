import { useEffect } from 'react';
import { type DimensionValue } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { radius } from '@/constants/theme';
import { themedStyles } from '@/lib/theme';

type Props = {
  width?: DimensionValue;
  height: number;
  rounded?: number;
};

/** Placeholder block that gently pulses (static when Reduce Motion is on). */
export function Skeleton({ width = '100%', height, rounded = radius.sm }: Props) {
  const styles = useStyles();
  const reduceMotion = useReducedMotion();
  const opacity = useSharedValue(1);

  useEffect(() => {
    if (reduceMotion) return;
    opacity.value = withRepeat(withTiming(0.5, { duration: 800 }), -1, true);
  }, [opacity, reduceMotion]);

  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.block, { width, height, borderRadius: rounded }, style]}
    />
  );
}

const useStyles = themedStyles((colors) => ({
  block: {
    backgroundColor: colors.surfaceMuted,
  },
}));
