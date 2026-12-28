import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { spacing } from '@/constants/theme';
import { themedStyles } from '@/lib/theme';

import { Sketch } from './hand-drawn';

const TURN = Math.PI * 2;
/** The clock's full round. Each note swings a whole number of times in it, so the loop has no jump. */
const ROUND_MS = 20_000;
const SWINGS = [5, 4, 3];
/** Degrees either way. */
const REACH = 1.6;

/** One clock moves every note on a board. It stops while the board is out of sight. */
export function useSwayClock(running: boolean) {
  const reduceMotion = useReducedMotion();
  const clock = useSharedValue(0);
  useEffect(() => {
    if (!running || reduceMotion) return;
    clock.set(0);
    clock.set(withRepeat(withTiming(TURN, { duration: ROUND_MS, easing: Easing.linear }), -1));
    return () => clock.set(withTiming(0, { duration: 0 }));
  }, [running, reduceMotion, clock]);
  return clock;
}

type Props = {
  children: ReactNode;
  clock: SharedValue<number>;
  /** Its place on the board, so neighbours don't swing together. */
  index: number;
  width: number;
  /** Falls onto the board as it appears. */
  dropsIn?: boolean;
  onLanded?: () => void;
  yellow?: boolean;
};

/** A paper note hanging from a pin, swaying a little. Reduce Motion: it hangs still, at an angle. */
export function PinnedNote({ children, clock, index, width, dropsIn = false, onLanded, yellow }: Props) {
  const styles = useStyles();
  const reduceMotion = useReducedMotion();
  const drop = useSharedValue(dropsIn && !reduceMotion ? 1 : 0);
  useEffect(() => {
    if (!dropsIn) return;
    drop.set(withSpring(0, { damping: 11, stiffness: 110, mass: 0.9 }));
    onLanded?.();
  }, [drop, dropsIn, onLanded]);

  const swings = SWINGS[index % SWINGS.length];
  const phase = index * 1.9;
  const hang = useAnimatedStyle(() => ({
    transform: [
      { translateY: -260 * drop.get() },
      { rotate: `${REACH * Math.sin(clock.get() * swings + phase) - 20 * drop.get()}deg` },
    ],
  }));

  return (
    <Animated.View style={[styles.note, yellow && styles.yellow, { width }, hang]}>
      <View style={styles.pin} pointerEvents="none" importantForAccessibility="no-hide-descendants">
        <Sketch name="pin" size={26} />
      </View>
      {children}
    </Animated.View>
  );
}

const useStyles = themedStyles((colors) => ({
  note: {
    transformOrigin: '50% 0%',
    padding: spacing.sm,
    borderRadius: 5,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    shadowColor: colors.shadow,
    shadowOpacity: 0.14,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  yellow: {
    backgroundColor: colors.note,
    borderColor: colors.note,
  },
  pin: {
    position: 'absolute',
    top: -14,
    alignSelf: 'center',
    zIndex: 1,
  },
}));
