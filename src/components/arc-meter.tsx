import { useEffect, type ReactNode } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { useColors } from '@/lib/theme';

import { Sketch } from './hand-drawn';

const RING = require('@/assets/meter/ring.png');
const SHINE = require('@/assets/meter/shine.png');
const TICKS = require('@/assets/meter/ticks.png');

// Sizes in the drawings in assets/meter. The arc is the top half of a circle.
const WIDTH = 300;
const HEIGHT = 166;
const CENTER = WIDTH / 2;
const RADIUS = 126;
const THICKNESS = 24;
const BANANA = 56;

/**
 * A hand-drawn half circle that fills from left to right, with a banana riding the end of it.
 * `progress` runs from 0 to 1; children sit in the middle. It slides on every change, or jumps
 * there under Reduce Motion.
 *
 * The full arc is already painted, behind a window covering half the circle. Turning the window
 * uncovers it; the paint inside turns back by the same angle, so it stays put. A second window,
 * which doesn't turn, hides whatever swings below the ends.
 */
export function ArcMeter({ progress, width, children }: { progress: number; width: number; children: ReactNode }) {
  const colors = useColors();
  const scale = width / WIDTH;
  const shown = useSharedValue(0);
  useEffect(() => {
    shown.set(withTiming(progress, { duration: 900, easing: Easing.out(Easing.cubic) }));
  }, [progress, shown]);

  const turned = useAnimatedStyle(() => ({ transform: [{ rotate: `${(shown.get() - 1) * 180}deg` }] }));
  const turnedBack = useAnimatedStyle(() => ({ transform: [{ rotate: `${(1 - shown.get()) * 180}deg` }] }));
  const banana = useAnimatedStyle(() => {
    const angle = Math.PI * (1 - shown.get());
    return {
      transform: [
        { translateX: RADIUS * Math.cos(angle) },
        { translateY: -RADIUS * Math.sin(angle) },
        { rotate: `${(shown.get() - 0.5) * 50}deg` },
      ],
    };
  });

  return (
    <View style={{ width, height: HEIGHT * scale }}>
      <View style={[styles.drawing, { transform: [{ scale }] }]} importantForAccessibility="no-hide-descendants">
        <Image source={RING} style={styles.paint} tintColor={colors.surfaceMuted} fadeDuration={0} />
        <Image source={TICKS} style={styles.paint} tintColor={colors.border} fadeDuration={0} />
        {progress > 0 ? <View style={[styles.start, { backgroundColor: colors.accentFill }]} /> : null}
        <View style={styles.window}>
          <Animated.View style={[styles.circle, turned]}>
            <View style={styles.window}>
              <Animated.View style={[styles.circle, turnedBack]}>
                <Image source={RING} style={styles.paint} tintColor={colors.accentFill} fadeDuration={0} />
                <Image source={SHINE} style={[styles.paint, styles.shine]} tintColor={colors.onAccent} fadeDuration={0} />
                <Image source={TICKS} style={styles.paint} tintColor={colors.accent} fadeDuration={0} />
              </Animated.View>
            </View>
          </Animated.View>
        </View>
        <Animated.View style={[styles.banana, banana]}>
          <Sketch name="bananaWhole" size={BANANA} />
        </Animated.View>
      </View>
      <View style={styles.middle}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  drawing: {
    position: 'absolute',
    width: WIDTH,
    height: HEIGHT,
    transformOrigin: 'top left',
  },
  paint: {
    position: 'absolute',
    width: WIDTH,
    height: HEIGHT,
  },
  shine: {
    opacity: 0.35,
  },
  // The arc's round left end, which the window would cut off.
  start: {
    position: 'absolute',
    left: CENTER - RADIUS - THICKNESS / 2,
    top: CENTER - THICKNESS / 2,
    width: THICKNESS,
    height: THICKNESS,
    borderRadius: THICKNESS / 2,
  },
  circle: {
    position: 'absolute',
    width: WIDTH,
    height: WIDTH,
  },
  window: {
    width: WIDTH,
    height: CENTER,
    overflow: 'hidden',
  },
  banana: {
    position: 'absolute',
    left: CENTER - BANANA / 2,
    top: CENTER - BANANA / 2,
  },
  middle: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
});
