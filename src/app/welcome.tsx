import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { HandText } from '@/components/hand-drawn';
import { Icon } from '@/components/icon';
import { fonts, palettes, spacing } from '@/constants/theme';
import { ThemeContext } from '@/lib/theme';
import { finishWelcome } from '@/lib/welcome';

const BLUE = palettes.day.accent;
const WHITE = palettes.day.onAccent;

/** The headline steps to the right line by line and ends in handwriting. */
type Story = { lines: [string, string]; hand: string; body: string; art: number };

const STORIES: Story[] = [
  {
    lines: ['Welcome to', 'our little'],
    hand: 'kitchen!',
    body: 'This is potatoes, a cozy place for people who like food. Have fun while you’re here.',
    art: require('@/assets/pixel-icons/banana-whole.png'),
  },
  {
    lines: ['Time to', 'eat good'],
    hand: 'things!',
    body: 'Log what you eat in a few taps, and watch good days add up.',
    art: require('@/assets/pixel-icons/feast.png'),
  },
  {
    lines: ['Cook', 'straight from'],
    hand: 'reels!',
    body: 'Share a cooking reel from Instagram and we’ll turn it into a recipe.',
    art: require('@/assets/pixel-icons/reel.png'),
  },
  {
    lines: ['Pull up a chair', 'at the'],
    hand: 'Tavern!',
    body: 'Show off your dishes and see what other cooks are making.',
    art: require('@/assets/pixel-icons/mug.png'),
  },
];

/** The first thing a new person sees. Always white on blue, so it stays in the day theme. */
export default function WelcomeScreen() {
  return (
    <ThemeContext value="day">
      <Stories />
    </ThemeContext>
  );
}

/** Four stories. Tap for the next one, or the left edge to go back. */
function Stories() {
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  // Drawn for a 390-point phone; the headline shrinks on narrower ones.
  const scale = Math.min(1, useWindowDimensions().width / 390);
  const [index, setIndex] = useState(0);
  const story = STORIES[index];
  const last = index === STORIES.length - 1;
  const plain = { fontSize: 38 * scale, lineHeight: 46 * scale };

  const next = () => (last ? finishWelcome({ skipped: false }) : setIndex(index + 1));
  const back = () => setIndex(Math.max(0, index - 1));

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={next}
        accessibilityRole="button"
        accessibilityLabel={`${story.lines.join(' ')} ${story.hand} ${story.body}`}
        accessibilityHint={last ? 'Goes to sign in' : 'Shows the next story'}
      />
      <Pressable
        style={styles.back}
        onPress={back}
        disabled={index === 0}
        accessibilityRole="button"
        accessibilityLabel="Previous story"
      />

      <View pointerEvents="none" style={[styles.content, { paddingTop: insets.top + spacing.md }]}>
        <View style={styles.progress} accessibilityLabel={`Story ${index + 1} of ${STORIES.length}`}>
          {STORIES.map((s, i) => (
            <View key={s.hand} style={[styles.segment, i <= index && styles.segmentDone]} />
          ))}
        </View>

        <Animated.View
          key={index}
          entering={reduceMotion ? undefined : FadeInDown.duration(260)}
          style={styles.story}
          importantForAccessibility="no-hide-descendants">
          <AppText style={[styles.plain, plain]} maxFontSizeMultiplier={1.1}>
            {story.lines[0]}
          </AppText>
          <AppText style={[styles.plain, plain, { marginLeft: 84 * scale }]} maxFontSizeMultiplier={1.1}>
            {story.lines[1]}
          </AppText>
          <HandText size={76 * scale} color="onAccent" style={{ marginLeft: 116 * scale }} maxFontSizeMultiplier={1.1}>
            {story.hand}
          </HandText>
          <HandText size={24} color="onAccent" style={styles.body} maxFontSizeMultiplier={1.3}>
            {story.body}
          </HandText>
          <Image source={story.art} contentFit="contain" contentPosition="bottom right" style={[styles.art, index === 0 && styles.banana]} />
        </Animated.View>
      </View>

      {/* Above the back area, which it overlaps. Screen readers already have the whole-screen button. */}
      <Pressable
        onPress={next}
        accessible={false}
        style={({ pressed }) => [styles.go, { bottom: insets.bottom + spacing.xl }, pressed && styles.pressed]}>
        <Icon name={last ? 'check' : 'chevronRight'} size={22} color="accent" />
      </Pressable>

      {last ? null : (
        <Pressable
          onPress={() => finishWelcome({ skipped: true })}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Skip the introduction"
          style={({ pressed }) => [styles.skip, { top: insets.top + spacing.xl }, pressed && styles.pressed]}>
          <AppText variant="label" color="onAccent">
            Skip
          </AppText>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: BLUE,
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
    paddingHorizontal: spacing.xl,
  },
  progress: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  segment: {
    flex: 1,
    height: 3,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.3)',
  },
  segmentDone: {
    backgroundColor: WHITE,
  },
  story: {
    flex: 1,
    paddingTop: 52,
  },
  plain: {
    fontFamily: fonts.sans,
    letterSpacing: -1,
    color: WHITE,
  },
  body: {
    maxWidth: 270,
    marginTop: spacing.md,
  },
  // Takes the room that's left, running off the right edge.
  art: {
    flex: 1,
    marginTop: spacing.md,
    marginRight: -spacing.xl * 2,
    marginBottom: -spacing.md,
  },
  banana: {
    width: '64%',
    alignSelf: 'flex-end',
    marginRight: 0,
    marginBottom: spacing.xl * 2,
  },
  go: {
    position: 'absolute',
    left: spacing.xl,
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: WHITE,
  },
  skip: {
    position: 'absolute',
    right: spacing.xl,
    paddingVertical: spacing.sm,
  },
  pressed: {
    opacity: 0.6,
  },
});
