import { useState, type ReactNode } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { CookingScene } from '@/components/cooking-scene';
import { crispPixel } from '@/components/food-icon';
import { PixelText, Sprite } from '@/components/pixel';
import { palettes, spacing } from '@/constants/theme';
import { FOOD_SPRITES, type FoodSprite } from '@/lib/food-sprites';
import { ThemeContext, themedStyles } from '@/lib/theme';
import { finishWelcome } from '@/lib/welcome';

const PLATE: FoodSprite[][] = [
  ['avocado', 'egg', 'tomato'],
  ['strawberry', 'bowl', 'broccoli'],
  ['mango', 'paneer', 'corn'],
];

type Story = { title: string; body: string; background: string; art: ReactNode };

const STORIES: Story[] = [
  {
    title: 'WELCOME IN',
    body: 'This is potatoes, a cozy place for people who like food. Have fun while you’re here.',
    background: palettes.day.background,
    art: <Sprite name="banana" scale={12} />,
  },
  {
    title: 'EAT GOOD THINGS',
    body: 'Log what you eat in a few taps, and watch good days add up.',
    background: '#DFE5C3',
    art: <Plate />,
  },
  {
    title: 'COOK FROM REELS',
    body: 'Share a cooking reel from Instagram and we’ll turn it into a recipe.',
    background: '#F3DDB8',
    art: <CookingScene />,
  },
  {
    title: 'MEET THE TAVERN',
    body: 'Show off your dishes and see what other cooks are making. Pull up a chair!',
    background: '#EBCFB4',
    art: <Sprite name="mug" scale={12} />,
  },
];

/** The first thing a new person sees. The stories are painted for daylight, so they stay in the day theme. */
export default function WelcomeScreen() {
  return (
    <ThemeContext value="day">
      <Stories />
    </ThemeContext>
  );
}

/** Four stories. Tap for the next one, or the left edge to go back. */
function Stories() {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const [index, setIndex] = useState(0);
  const story = STORIES[index];
  const last = index === STORIES.length - 1;

  const next = () => (last ? finishWelcome({ skipped: false }) : setIndex(index + 1));
  const back = () => setIndex(Math.max(0, index - 1));

  return (
    <View style={[styles.screen, { backgroundColor: story.background }]}>
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={next}
        accessibilityRole="button"
        accessibilityLabel={`${story.title}. ${story.body}`}
        accessibilityHint={last ? 'Goes to sign in' : 'Shows the next story'}
      />
      <Pressable
        style={styles.back}
        onPress={back}
        disabled={index === 0}
        accessibilityRole="button"
        accessibilityLabel="Previous story"
      />

      <View
        pointerEvents="none"
        style={[styles.content, { paddingTop: insets.top + spacing.md, paddingBottom: insets.bottom + spacing.xl }]}>
        <View style={styles.progress} accessibilityLabel={`Story ${index + 1} of ${STORIES.length}`}>
          {STORIES.map((s, i) => (
            <View key={s.title} style={[styles.segment, i <= index && styles.segmentDone]} />
          ))}
        </View>

        <Animated.View
          key={index}
          entering={reduceMotion ? undefined : FadeInDown.duration(260)}
          style={styles.story}
          importantForAccessibility="no-hide-descendants">
          <View style={styles.art}>{story.art}</View>
          <PixelText size={24} bold style={styles.center}>
            {story.title}
          </PixelText>
          <AppText variant="body" color="textSecondary" style={[styles.center, styles.body]}>
            {story.body}
          </AppText>
        </Animated.View>

        <AppText variant="label" color="textSecondary" style={styles.center}>
          {last ? 'Tap to start' : 'Tap to continue'}
        </AppText>
      </View>

      {last ? null : (
        <Pressable
          onPress={() => finishWelcome({ skipped: true })}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Skip the introduction"
          style={({ pressed }) => [styles.skip, { top: insets.top + spacing.xl }, pressed && styles.pressed]}>
          <AppText variant="label" color="textSecondary">
            Skip
          </AppText>
        </Pressable>
      )}
    </View>
  );
}

function Plate() {
  const styles = useStyles();
  const size = 24 * crispPixel(3);
  return (
    <View style={styles.plate}>
      {PLATE.map((row) => (
        <View key={row[0]} style={styles.plateRow}>
          {row.map((food) => (
            <Image key={food} source={{ uri: FOOD_SPRITES[food] }} style={{ width: size, height: size }} fadeDuration={0} />
          ))}
        </View>
      ))}
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
  screen: {
    flex: 1,
    overflow: 'hidden',
  },
  back: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: '30%',
  },
  content: {
    flex: 1,
    paddingHorizontal: spacing.lg,
  },
  progress: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  segment: {
    flex: 1,
    height: 4,
    backgroundColor: 'rgba(58,40,23,0.18)',
  },
  segmentDone: {
    backgroundColor: colors.text,
  },
  story: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
  },
  art: {
    // Grows with the art, so it can't spill onto the text.
    minHeight: 260,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plate: {
    gap: spacing.md,
  },
  plateRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  center: {
    textAlign: 'center',
  },
  body: {
    maxWidth: 300,
  },
  skip: {
    position: 'absolute',
    right: spacing.lg,
    paddingVertical: spacing.sm,
  },
  pressed: {
    opacity: 0.6,
  },
}));
