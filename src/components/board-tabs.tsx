import { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { spacing } from '@/constants/theme';

import { HandText } from './hand-drawn';

type Props<K extends string> = {
  tabs: { key: K; label: string }[];
  selected: K;
  onSelect: (key: K) => void;
};

/** Tabs written straight on the board. The open one is bigger, with a marker line under it. */
export function BoardTabs<K extends string>({ tabs, selected, onSelect }: Props<K>) {
  return (
    <View style={styles.row} accessibilityRole="tablist">
      {tabs.map(({ key, label }) => {
        const active = key === selected;
        return (
          <Pressable
            key={key}
            onPress={() => onSelect(key)}
            hitSlop={8}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={label}
            style={({ pressed }) => [styles.tab, pressed && styles.pressed]}>
            <HandText size={active ? 40 : 27} color={active ? 'ink' : 'textTertiary'} maxFontSizeMultiplier={1.2}>
              {label}
            </HandText>
            {active ? <MarkerLine /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** Draws itself from left to right. */
function MarkerLine() {
  const reduceMotion = useReducedMotion();
  const [width, setWidth] = useState(0);
  const drawn = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => {
    drawn.set(withTiming(1, { duration: 420 }));
  }, [drawn]);
  const reveal = useAnimatedStyle(() => ({ width: width * drawn.get() }));
  return (
    <View style={styles.line} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} pointerEvents="none">
      <Animated.View style={[styles.reveal, reveal]}>
        <Image
          source={require('@/assets/marker-line.png')}
          style={{ width, height: LINE }}
          resizeMode="stretch"
          fadeDuration={0}
          accessible={false}
        />
      </Animated.View>
    </View>
  );
}

const LINE = 9;

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.xl,
    height: 68,
    paddingHorizontal: spacing.lg + spacing.xs,
    paddingBottom: spacing.sm,
  },
  tab: {
    minHeight: 48,
    justifyContent: 'flex-end',
    paddingBottom: LINE,
  },
  line: {
    position: 'absolute',
    left: -3,
    right: -3,
    bottom: 0,
    height: LINE,
  },
  reveal: {
    height: LINE,
    overflow: 'hidden',
  },
  pressed: {
    opacity: 0.6,
  },
});
