import { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { faded, spacing } from '@/constants/theme';

import { AppText } from './app-text';
import { HandText } from './hand-drawn';

export type HandTab<K extends string> = { key: K; label: string; count?: number };

type Props<K extends string> = {
  tabs: HandTab<K>[];
  selected: K;
  onSelect: (key: K) => void;
};

/** Page titles you can switch between, in handwriting. The open one is bigger, with a marker line under it. */
export function HandTabs<K extends string>({ tabs, selected, onSelect }: Props<K>) {
  return (
    <View style={styles.row} accessibilityRole="tablist">
      {tabs.map(({ key, label, count }) => {
        const active = key === selected;
        return (
          <Pressable
            key={key}
            onPress={() => onSelect(key)}
            hitSlop={8}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={count == null ? label : `${label}, ${count}`}
            style={({ pressed }) => [styles.tab, pressed && styles.pressed]}>
            <HandText size={active ? 40 : 27} color={active ? 'ink' : 'textTertiary'} maxFontSizeMultiplier={1.2}>
              {label}
            </HandText>
            {count == null ? null : (
              <AppText variant="caption" color="textSecondary" tabular style={active ? styles.count : styles.smallCount}>
                {count}
              </AppText>
            )}
            {active ? <MarkerLine /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** Draws itself from left to right. */
export function MarkerLine() {
  const reduceMotion = useReducedMotion();
  const [width, setWidth] = useState(0);
  const drawn = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => {
    drawn.set(withTiming(1, { duration: 260 }));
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
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  tab: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.xs,
    paddingBottom: LINE,
  },
  count: {
    marginBottom: 10,
  },
  smallCount: {
    marginBottom: 6,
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
    opacity: faded.pressed,
  },
});
