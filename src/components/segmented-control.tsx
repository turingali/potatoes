import { useState } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, withSpring, withTiming } from 'react-native-reanimated';

import { radius, spacing } from '@/constants/theme';
import { themedStyles } from '@/lib/theme';

import { AppText } from './app-text';

export type Segment<K extends string> = { key: K; label: string; count?: number };

type Props<K extends string> = {
  segments: Segment<K>[];
  selected: K;
  onSelect: (key: K) => void;
};

const PAD = 3;
const SPRING = { damping: 26, stiffness: 320, mass: 0.7 };

/**
 * A quiet segmented control: one raised thumb that springs between equal-width segments.
 * Counts sit beside each label in tabular figures. Reduce Motion: the thumb moves instantly.
 */
export function SegmentedControl<K extends string>({ segments, selected, onSelect }: Props<K>) {
  const styles = useStyles();
  const reduceMotion = useReducedMotion();
  const [width, setWidth] = useState(0);
  const index = Math.max(
    0,
    segments.findIndex((s) => s.key === selected),
  );
  const segmentWidth = width > 0 ? (width - PAD * 2) / segments.length : 0;

  const thumb = useAnimatedStyle(() => {
    const x = index * segmentWidth;
    return {
      width: segmentWidth,
      transform: [{ translateX: reduceMotion ? withTiming(x, { duration: 0 }) : withSpring(x, SPRING) }],
    };
  });

  return (
    <View
      style={styles.track}
      accessibilityRole="tablist"
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}>
      {segmentWidth > 0 ? <Animated.View style={[styles.thumb, thumb]} /> : null}
      {segments.map((s) => {
        const active = s.key === selected;
        return (
          <Pressable
            key={s.key}
            onPress={() => onSelect(s.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={s.count != null ? `${s.label}, ${s.count}` : s.label}
            style={styles.segment}>
            <AppText variant="label" color={active ? 'text' : 'textSecondary'}>
              {s.label}
            </AppText>
            {s.count != null ? (
              <AppText variant="caption" color={active ? 'textSecondary' : 'textTertiary'} tabular>
                {s.count}
              </AppText>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
  track: {
    flexDirection: 'row',
    padding: PAD,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  thumb: {
    position: 'absolute',
    top: PAD,
    bottom: PAD,
    left: PAD,
    borderRadius: radius.md - PAD,
    backgroundColor: colors.raised,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    shadowColor: colors.shadow,
    shadowOpacity: 0.08,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    // No elevation: Android would draw the thumb over the labels.
  },
  segment: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs + 2,
    minHeight: 38,
  },
}));
