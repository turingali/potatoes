import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { spacing } from '@/constants/theme';

import { AppText } from './app-text';
import { Button } from './button';
import { CookingScene } from './cooking-scene';
import { PixelText } from './pixel';
import { SheetFrame } from './sheet-frame';

const MESSAGES = [
  'Picking out the ingredients…',
  'Measuring a pinch of this and that…',
  'Putting the steps in order…',
  'Working out the nutrition…',
  'Letting it simmer…',
];

export function CookingLoader({ starting }: { starting?: string }) {
  const router = useRouter();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (starting) return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % MESSAGES.length), 6000);
    return () => clearInterval(timer);
  }, [starting]);

  return (
    <SheetFrame
      title="Import a recipe"
      footer={!starting && <Button label="Keep cooking in background" onPress={() => router.back()} />}>
      <View style={styles.scene} accessible accessibilityRole="progressbar" accessibilityLabel="Cooking your recipe">
        <CookingScene />
      </View>
      <View style={styles.copy}>
        <PixelText size={16} bold style={styles.center} accessibilityRole="header">
          COOKING…
        </PixelText>
        <AppText variant="label" style={styles.center} accessibilityLiveRegion="polite">
          {starting ? `${starting}…` : MESSAGES[index]}
        </AppText>
        <AppText variant="body" color="textSecondary" style={styles.center}>
          {starting ? 'This usually takes about a minute.' : 'You can close this sheet. Your recipe will be in Saved → Recipes.'}
        </AppText>
      </View>
    </SheetFrame>
  );
}

const styles = StyleSheet.create({
  scene: {
    marginHorizontal: -spacing.lg,
    alignItems: 'center',
    overflow: 'hidden',
  },
  copy: {
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
  },
  center: {
    textAlign: 'center',
  },
});
