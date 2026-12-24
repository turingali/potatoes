import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { colors, spacing } from '@/constants/theme';

import { AppText } from './app-text';
import { CookingScene } from './cooking-scene';
import { PixelFrame, PixelText, SegmentBar } from './pixel';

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
 * Loading screen for a recipe import, in the style of a game's loading screen: ingredients
 * tumbling into a pot over a fire, a segmented bar, the current step and a rotating tip. The bar
 * is an estimate (it eases toward full over about a minute and never claims to be done). Under
 * Reduce Motion the scene holds still, with the same text.
 */
export function CookingLoader() {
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
        <CookingScene />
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
    // Out to the panel's edges, past its padding.
    marginHorizontal: -spacing.xl,
    alignItems: 'center',
    overflow: 'hidden',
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
