import { useEffect } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { useColors } from '@/lib/theme';

const BANANA = require('@/assets/meter/banana.png');

/** The drawing is this many big pixels across and down. */
const COLUMNS = 16;
const ROWS = 12;

/**
 * A big pixel banana that colours in from left to right. `progress` runs from 0 to 1. It fills one
 * column of pixels at a time, or jumps there under Reduce Motion.
 *
 * The full banana is already painted, behind a window as wide as the drawing. Sliding the window
 * uncovers it; the paint inside slides back by the same amount, so it stays put.
 */
export function BananaMeter({ progress, width }: { progress: number; width: number }) {
  const colors = useColors();
  // Whole points per pixel keep every column the same width.
  const pixel = Math.floor(width / COLUMNS);
  const size = { width: pixel * COLUMNS, height: pixel * ROWS };
  // Anything eaten shows, and only a met goal is full.
  const columns = progress <= 0 ? 0 : progress >= 1 ? COLUMNS : Math.min(COLUMNS - 1, Math.max(1, Math.round(progress * COLUMNS)));
  const shown = useSharedValue(0);
  useEffect(() => {
    shown.set(withTiming(columns, { duration: 900, easing: Easing.out(Easing.cubic) }));
  }, [columns, shown]);

  const window = useAnimatedStyle(() => ({
    transform: [{ translateX: (Math.round(shown.get()) - COLUMNS) * pixel }],
  }));
  const paint = useAnimatedStyle(() => ({
    transform: [{ translateX: (COLUMNS - Math.round(shown.get())) * pixel }],
  }));

  return (
    <View style={[size, styles.clip]} importantForAccessibility="no-hide-descendants">
      <Image source={BANANA} style={[styles.layer, size]} tintColor={colors.surfaceMuted} fadeDuration={0} />
      <Animated.View style={[styles.layer, styles.clip, size, window]}>
        <Animated.View style={paint}>
          <Image source={BANANA} style={size} fadeDuration={0} />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  clip: {
    overflow: 'hidden',
  },
  layer: {
    position: 'absolute',
  },
});
