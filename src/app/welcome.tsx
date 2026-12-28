import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { HandText } from '@/components/hand-drawn';
import { Icon } from '@/components/icon';
import { fonts, spacing, type ScreenPalette } from '@/constants/theme';
import { ScreenContext, ThemeContext, useColors } from '@/lib/theme';
import { finishWelcome } from '@/lib/welcome';

type Story = { lines: [string, string]; hand: string; body: string; art: number; palette: ScreenPalette };

const STORIES: Story[] = [
  {
    lines: ['Welcome to', 'our little'],
    palette: 'today',
    hand: 'kitchen!',
    body: 'This is potatoes, a cozy place for people who like food. Have fun while you’re here.',
    art: require('@/assets/sketches/splash.png'),
  },
  {
    lines: ['Time to', 'eat good'],
    palette: 'log',
    hand: 'things!',
    body: 'Log what you eat in a few taps, and watch good days add up.',
    art: require('@/assets/sketches/feast.png'),
  },
  {
    lines: ['Cook', 'straight from'],
    palette: 'recipe',
    hand: 'reels!',
    body: 'Share a cooking reel from Instagram and we’ll turn it into a recipe.',
    art: require('@/assets/sketches/reel.png'),
  },
  {
    lines: ['Pull up a chair', 'at the'],
    palette: 'tavern',
    hand: 'Tavern!',
    body: 'Show off your dishes and see what other cooks are making.',
    art: require('@/assets/sketches/mug.png'),
  },
];

export default function WelcomeScreen() {
  const [index, setIndex] = useState(0);
  return (
    <ThemeContext value="day">
      <ScreenContext value={STORIES[index].palette}>
        <Stories index={index} setIndex={setIndex} />
      </ScreenContext>
    </ThemeContext>
  );
}

/** Four stories. Tap for the next one, or the left edge to go back. */
function Stories({ index, setIndex }: { index: number; setIndex: (index: number) => void }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  // Drawn for a 390-point phone; the headline shrinks on narrower ones.
  const scale = Math.min(1, useWindowDimensions().width / 390);
  const story = STORIES[index];
  const last = index === STORIES.length - 1;
  const plain = { fontSize: 38 * scale, lineHeight: 46 * scale };

  const next = () => (last ? finishWelcome({ skipped: false }) : setIndex(index + 1));
  const back = () => setIndex(Math.max(0, index - 1));

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <StatusBar style={story.palette === 'tavern' ? 'light' : 'dark'} />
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
            <View key={s.hand} style={[styles.segment, { backgroundColor: colors.text, opacity: i <= index ? 1 : 0.24 }]} />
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
          <AppText style={[styles.plain, plain]} maxFontSizeMultiplier={1.1}>
            {story.lines[1]}
          </AppText>
          <HandText size={76 * scale} adjustsFontSizeToFit numberOfLines={1} maxFontSizeMultiplier={1.1}>
            {story.hand}
          </HandText>
          <HandText size={24} style={styles.body} maxFontSizeMultiplier={1.3}>
            {story.body}
          </HandText>
          <Image source={story.art} tintColor={colors.text} contentFit="contain" contentPosition="bottom right" style={styles.art} />
        </Animated.View>
      </View>

      {/* Above the back area, which it overlaps. Screen readers already have the whole-screen button. */}
      <Pressable
        onPress={next}
        accessible={false}
        style={({ pressed }) => [styles.go, { backgroundColor: colors.accentFill, bottom: insets.bottom + spacing.xl }, pressed && styles.pressed]}>
        <Icon name={last ? 'check' : 'chevronRight'} size={22} color="onAccent" />
      </Pressable>

      {last ? null : (
        <Pressable
          onPress={() => finishWelcome({ skipped: true })}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Skip the introduction"
          style={({ pressed }) => [styles.skip, { top: insets.top + spacing.xl }, pressed && styles.pressed]}>
          <AppText variant="label">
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
  },
  story: {
    flex: 1,
    paddingTop: 52,
  },
  plain: {
    fontFamily: fonts.hand,
    letterSpacing: -1,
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
  go: {
    position: 'absolute',
    left: spacing.xl,
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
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
