import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { spacing } from '@/constants/theme';
import { useRouter } from '@/lib/navigation';

import { AppText } from './app-text';
import { Button } from './button';
import { CookingScene } from './cooking-scene';
import { HandText } from './hand-drawn';
import { SheetFrame } from './sheet-frame';

const MESSAGES = [
  'Picking out the ingredients…',
  'Measuring a pinch of this and that…',
  'Putting the steps in order…',
  'Working out the nutrition…',
  'Letting it simmer…',
];

type Props = {
  /** What's happening before the recipe starts cooking, e.g. an upload. */
  starting?: string;
  /** Reading what someone wrote, which only takes a few seconds. */
  written?: boolean;
};

export function CookingLoader({ starting, written }: Props) {
  const router = useRouter();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (starting) return;
    const every = written ? 2500 : 6000;
    const timer = setInterval(() => setIndex((i) => (i + 1) % MESSAGES.length), every);
    return () => clearInterval(timer);
  }, [starting, written]);

  return (
    <SheetFrame
      title={written ? 'New recipe' : 'Import a recipe'}
      footer={!starting && !written && <Button label="Keep cooking in background" onPress={() => router.back()} />}>
      <View style={styles.scene} accessible accessibilityRole="progressbar" accessibilityLabel="Cooking your recipe">
        <CookingScene />
      </View>
      <View style={styles.copy}>
        <HandText size={34} style={styles.center} accessibilityRole="header">
          Cooking…
        </HandText>
        <AppText variant="label" style={styles.center} accessibilityLiveRegion="polite">
          {starting ? `${starting}…` : MESSAGES[index]}
        </AppText>
        <AppText variant="body" color="textSecondary" style={styles.center}>
          {written ? 'Just a few seconds.' : starting ? 'This usually takes about a minute.' : 'You can close this sheet. Your recipe will be in Saved → Recipes.'}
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
