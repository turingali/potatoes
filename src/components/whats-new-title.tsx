import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { faded } from '@/constants/theme';

import { AppText } from './app-text';
import { Sketch } from './hand-drawn';

/** Where each spark sits around the words, its size, and when it lights up. */
const SPARKS = [
  { top: 0, right: -26, size: 24, delay: 0 },
  { top: 26, right: -42, size: 15, delay: 500 },
  { top: -8, right: 32, size: 14, delay: 950 },
  { top: 36, right: 64, size: 12, delay: 1300 },
];

/** Stands in for the "Today" title while there's an update to see. It glitters. */
export function WhatsNewTitle({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel="What’s new"
      accessibilityHint="Shows what the latest update brought"
      style={({ pressed }) => [styles.title, pressed && styles.pressed]}>
      <AppText variant="title" color="onBackdrop" numberOfLines={1} adjustsFontSizeToFit>What’s new</AppText>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        {SPARKS.map((spark) => (
          <Spark key={spark.delay} {...spark} />
        ))}
      </View>
    </Pressable>
  );
}

function Spark({ top, right, size, delay }: (typeof SPARKS)[number]) {
  const reduceMotion = useReducedMotion();
  const glow = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => {
    if (reduceMotion) return;
    const twinkle = withTiming(1, { duration: 800, easing: Easing.inOut(Easing.quad) });
    glow.set(withDelay(delay, withRepeat(twinkle, -1, true)));
  }, [reduceMotion, delay, glow]);
  const style = useAnimatedStyle(() => ({
    opacity: glow.get(),
    transform: [{ scale: 0.5 + glow.get() * 0.5 }],
  }));
  return (
    <Animated.View style={[styles.spark, { top, right }, style]}>
      <Sketch name="spark" size={size} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  title: {
    alignSelf: 'flex-start',
  },
  pressed: {
    opacity: faded.pressed,
  },
  spark: {
    position: 'absolute',
  },
});
