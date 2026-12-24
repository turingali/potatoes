import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
  Easing,
} from 'react-native-reanimated';

import { colors, spacing } from '@/constants/theme';

import { AppText } from './app-text';
import { PixelFrame, PixelText, SegmentBar, Sprite } from './pixel';

/** One sprite pixel, in points. */
const PX = 5;

/** What usually happens when, for a typical one-minute reel. Labels only; the server doesn't report steps. */
const STEPS = [
  { after: 0, label: 'Fetching the reel' },
  { after: 8, label: 'Listening to the cook' },
  { after: 30, label: 'Picking the best shots' },
  { after: 45, label: 'Writing your recipe card' },
] as const;

const TIPS = [
  'You can close this. The recipe keeps cooking and lands in Saved.',
  'Save a recipe as a meal, then log it from Saved in one tap.',
  'Change the servings on a recipe and every ingredient scales.',
  'If Instagram won’t hand over a reel, upload the video instead.',
  'Amounts are estimates from the video. Tweak them in Edit.',
];

/**
 * Loading screen for a recipe import, in the style of a game's loading screen: a pot bubbling
 * over a fire, a segmented bar, the current step and a rotating tip. The bar is an estimate
 * (it eases toward full over about a minute and never claims to be done). Reduce Motion: no
 * flicker or bubbles, same text.
 */
export function CookingLoader() {
  const reduceMotion = useReducedMotion();
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, []);

  const step = [...STEPS].reverse().find((s) => seconds >= s.after) ?? STEPS[0];
  const tip = TIPS[Math.floor(seconds / 7) % TIPS.length];
  // 1 − e^(−t/40): ~53% at 30s, ~78% at 60s, then crawls; capped so it never looks finished.
  const progress = Math.min(0.95, 1 - Math.exp(-seconds / 40));

  return (
    <PixelFrame contentStyle={styles.panel}>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={`Cooking up your recipe: ${step.label}. This usually takes about a minute.`}
        style={styles.scene}>
        <Bubbles animate={!reduceMotion} />
        <Sprite name="pot" scale={PX} />
        <Fire animate={!reduceMotion} />
      </View>

      <PixelText size={16} bold style={styles.center} accessibilityRole="header">
        COOKING…
      </PixelText>

      <View style={styles.bar}>
        <SegmentBar value={progress} max={1} segments={16} color={colors.gold} height={12} />
        <AppText variant="label" color="textSecondary" style={styles.center} accessibilityLiveRegion="polite">
          {step.label}…
        </AppText>
      </View>

      <View style={styles.tip}>
        <PixelText size={8} color="wood" bold>
          TIP
        </PixelText>
        <AppText variant="caption" color="textSecondary" style={styles.flex}>
          {tip}
        </AppText>
      </View>
    </PixelFrame>
  );
}

function Fire({ animate }: { animate: boolean }) {
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    if (!animate) return;
    const id = setInterval(() => setFrame((f) => 1 - f), 220);
    return () => clearInterval(id);
  }, [animate]);
  return <Sprite name={frame ? 'fireB' : 'fireA'} scale={PX} />;
}

/** Three steam/bubble pixels drifting up from the pot, staggered. */
function Bubbles({ animate }: { animate: boolean }) {
  return (
    <View style={styles.bubbles} importantForAccessibility="no-hide-descendants">
      {[2, 6, 9].map((column, i) => (
        <Bubble key={column} left={column * PX} delay={i * 450} animate={animate} />
      ))}
    </View>
  );
}

function Bubble({ left, delay, animate }: { left: number; delay: number; animate: boolean }) {
  const t = useSharedValue(0);
  useEffect(() => {
    if (!animate) return;
    t.value = withDelay(delay, withRepeat(withTiming(1, { duration: 1400, easing: Easing.out(Easing.quad) }), -1));
  }, [animate, delay, t]);
  const style = useAnimatedStyle(() => ({
    opacity: animate ? 1 - t.value : 0.6,
    // Snap to the pixel grid so it moves like a sprite, not a smooth blob.
    transform: [{ translateY: -Math.round(t.value * 6) * PX }],
  }));
  return <Animated.View style={[styles.bubble, { left }, style]} />;
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  center: {
    textAlign: 'center',
  },
  panel: {
    alignItems: 'stretch',
    gap: spacing.lg,
    padding: spacing.xl,
    backgroundColor: colors.surface,
    borderColor: colors.woodDark,
  },
  scene: {
    alignSelf: 'center',
    alignItems: 'center',
    paddingTop: 7 * PX,
  },
  bubbles: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 7 * PX,
  },
  bubble: {
    position: 'absolute',
    bottom: 0,
    width: PX,
    height: PX,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.textTertiary,
  },
  bar: {
    gap: spacing.sm,
  },
  tip: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'baseline',
    paddingTop: spacing.md,
    borderTopWidth: 2,
    borderTopColor: colors.surfaceMuted,
    borderStyle: 'dashed',
  },
});
