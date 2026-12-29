import { useEffect } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { AppText } from '@/components/app-text';
import { SLIDE } from '@/components/swipe-pages';
import { fonts, spacing } from '@/constants/theme';
import { themedStyles } from '@/lib/theme';

export type DialNumber = { label: string; value: string; unit: string };

type Props = {
  numbers: DialNumber[];
  index: number;
  onIndexChange: (index: number) => void;
};

/** Points a second. A flick this fast moves on even if it was short. */
const FLICK = 400;
/** How far apart the numbers sit, as a share of the screen: close enough that the next ones peek in. */
const PITCH = 0.41;

/** One big number with its neighbours peeking in from the sides. Swipe, or tap a neighbour, to move. */
export function NumberDial({ numbers, index, onIndexChange }: Props) {
  const styles = useStyles();
  const reduceMotion = useReducedMotion();
  const pitch = useWindowDimensions().width * PITCH;
  const position = useSharedValue(index);
  const grabbedAt = useSharedValue(0);
  const last = numbers.length - 1;

  useEffect(() => {
    position.set(reduceMotion ? index : withTiming(index, SLIDE));
  }, [index, reduceMotion, position]);

  const swipe = usePanGesture({
    activeOffsetX: [-10, 10],
    failOffsetY: [-20, 20],
    onActivate: (e) => {
      grabbedAt.set(position.get() * pitch + e.translationX);
    },
    onUpdate: (e) => {
      position.set(Math.min(last, Math.max(0, (grabbedAt.get() - e.translationX) / pitch)));
    },
    onDeactivate: (e) => {
      const flick = Math.abs(e.velocityX) > FLICK ? -Math.sign(e.velocityX) : 0;
      const nearest = Math.round(position.get());
      const next = Math.min(last, Math.max(0, nearest === index ? index + flick : nearest));
      position.set(reduceMotion ? next : withTiming(next, SLIDE));
      if (next !== index) scheduleOnRN(onIndexChange, next);
    },
  });

  return (
    <GestureHandlerRootView>
      <GestureDetector gesture={swipe}>
        <View style={styles.window} collapsable={false}>
          {numbers.map((number, i) => (
            <Page
              key={number.label}
              number={number}
              at={i}
              position={position}
              pitch={pitch}
              active={i === index}
              onPress={() => onIndexChange(i)}
            />
          ))}
        </View>
      </GestureDetector>
      <View style={styles.dots} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {numbers.map((number, i) => (
          <View key={number.label} style={[styles.dot, i === index && styles.dotActive]} />
        ))}
      </View>
    </GestureHandlerRootView>
  );
}

type PageProps = {
  number: DialNumber;
  at: number;
  position: SharedValue<number>;
  pitch: number;
  active: boolean;
  onPress: () => void;
};

function Page({ number, at, position, pitch, active, onPress }: PageProps) {
  const styles = useStyles();
  const { label, value, unit } = number;

  const place = useAnimatedStyle(() => ({ transform: [{ translateX: (at - position.get()) * pitch }] }));
  const grow = useAnimatedStyle(() => {
    const away = Math.abs(at - position.get());
    return {
      opacity: interpolate(away, [0, 1], [1, 0.5], 'clamp'),
      transform: [{ scale: interpolate(away, [0, 1], [1, 0.6], 'clamp') }],
    };
  });

  return (
    <Animated.View style={[styles.page, place]} pointerEvents="box-none">
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${value ? `${value} ${unit}` : 'blank'}`}
        accessibilityState={{ selected: active }}
        accessibilityLiveRegion={active ? 'polite' : 'none'}
        style={styles.number}>
        <AppText color="textSecondary" maxFontSizeMultiplier={1.2}>
          {label}
        </AppText>
        <Animated.View style={[styles.valueRow, grow]}>
          <AppText color={value ? 'text' : 'textTertiary'} style={styles.value} maxFontSizeMultiplier={1.1}>
            {value || '0'}
          </AppText>
          <AppText color="textSecondary" style={styles.unit} maxFontSizeMultiplier={1.1}>
            {unit}
          </AppText>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

const useStyles = themedStyles((colors) => ({
  window: {
    height: 100,
    overflow: 'hidden',
  },
  page: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
  },
  number: {
    alignItems: 'center',
    minWidth: 72,
  },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.xs,
  },
  value: {
    fontFamily: fonts.sansSemiBold,
    fontSize: 56,
    lineHeight: 68,
    letterSpacing: -1,
  },
  unit: {
    fontSize: 20,
    lineHeight: 28,
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.border,
  },
  dotActive: {
    width: 18,
    backgroundColor: colors.accentFill,
  },
}));
