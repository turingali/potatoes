import { Image, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';

import * as art from '@/lib/food-sprites';
import { useColors } from '@/lib/theme';

// The world is measured in points and seconds; y points down.
/** Wider than the panel on a phone, which trims it, so food flies in from the panel's edges. */
const WIDTH = 384;
const POT = { x: WIDTH / 2 - 54, y: 64, w: 108, h: 96 };
const FIRE = { x: WIDTH / 2 - 72, y: 124, w: 144, h: 40, frames: 4 };
const HEIGHT = FIRE.y + FIRE.h;
const FOOD = 48;
/** Where food disappears into the soup. */
const SOUP_Y = POT.y + 18;

const GRAVITY = 440;
/** Seconds between throws. */
const EVERY = 1.6;
const START = { x: -FOOD / 2, y: 80 };
const PEAK_Y = 28;

// Everything else about a throw follows from gravity.
const LIFT = Math.sqrt(2 * GRAVITY * (START.y - PEAK_Y));
const LAND_AT = LIFT / GRAVITY + Math.sqrt((2 * (SOUP_Y - PEAK_Y)) / GRAVITY);
const DRIFT = (WIDTH / 2 - START.x) / LAND_AT;
/** The food's underside touches the soup a little before its middle does. */
const SPLASH_AT = LIFT / GRAVITY + Math.sqrt((2 * (SOUP_Y - 18 - PEAK_Y)) / GRAVITY);

const DROPS = [
  { vx: -52, vy: -116 },
  { vx: -26, vy: -152 },
  { vx: 6, vy: -128 },
  { vx: 30, vy: -160 },
  { vx: 54, vy: -108 },
];
const STRIPS = Object.values(art.TUMBLE_STRIPS);

/**
 * Ingredients tumbling into a pot over a fire. One clock drives it all: each part works out where
 * it is from the time, on the UI thread. The flames and the tumbling change a few
 * times a second, like a flip book. Still under Reduce Motion.
 */
export function CookingScene() {
  const reduceMotion = useReducedMotion();
  const colors = useColors();
  const clock = useSharedValue(0);
  useFrameCallback((frame) => {
    clock.value = frame.timeSinceFirstFrame / 1000;
  }, !reduceMotion);

  const pot = useAnimatedStyle(() => {
    // A damped spring, set off by each landing.
    const since = (clock.value % EVERY) - SPLASH_AT;
    const squash = since > 0 ? 0.09 * Math.exp(-7 * since) * Math.sin(24 * since) : 0;
    return { transform: [{ scaleX: 1 + squash * 0.7 }, { scaleY: 1 - squash }] };
  });
  const fire = useAnimatedStyle(() => ({
    transform: [{ translateX: -(Math.floor(clock.value * 8) % FIRE.frames) * FIRE.w }],
  }));

  return (
    <View style={[styles.clip, { width: WIDTH, height: HEIGHT }]}>
      <View style={[styles.layer, styles.clip, { left: FIRE.x, top: FIRE.y, width: FIRE.w, height: FIRE.h }]}>
        <Animated.View style={fire}>
          <Image source={{ uri: art.FIRE_STRIP }} style={styles.fire} tintColor={colors.accent} fadeDuration={0} />
        </Animated.View>
      </View>
      <Animated.View style={[styles.layer, styles.pot, { left: POT.x, top: POT.y }, pot]}>
        <Image source={{ uri: art.POT_SHAPE }} style={[styles.layer, styles.potSize]} tintColor={colors.background} fadeDuration={0} />
        <Image source={{ uri: art.POT }} style={styles.potSize} tintColor={colors.accent} fadeDuration={0} />
      </Animated.View>
      {!reduceMotion && (
        <View style={[styles.layer, styles.clip, { left: 0, top: 0, width: WIDTH, height: SOUP_Y }]}>
          {STRIPS.map((uri, i) => (
            <Tossed key={i} uri={uri} turn={i} clock={clock} />
          ))}
          {DROPS.map((drop, i) => (
            <Drop key={i} {...drop} clock={clock} />
          ))}
        </View>
      )}
    </View>
  );
}

/** One food. They take turns, thrown from the left and the right alternately. */
function Tossed({ uri, turn, clock }: { uri: string; turn: number; clock: SharedValue<number> }) {
  const colors = useColors();
  const side = turn % 2 === 0 ? 1 : -1;
  const body = useAnimatedStyle(() => {
    const t = clock.value % EVERY;
    const mine = Math.floor(clock.value / EVERY) % STRIPS.length === turn;
    // The soup stops it going sideways; it keeps sinking.
    const x = WIDTH / 2 + side * (START.x + DRIFT * Math.min(t, LAND_AT) - WIDTH / 2);
    const y = START.y - LIFT * t + (GRAVITY * t * t) / 2;
    return {
      opacity: mine && y < SOUP_Y + FOOD ? 1 : 0,
      transform: [
        { translateX: x - FOOD / 2 },
        { translateY: Math.min(y, SOUP_Y + FOOD) - FOOD / 2 },
      ],
    };
  });
  const spin = useAnimatedStyle(() => {
    const step = Math.floor((clock.value % EVERY) * 12) % art.TUMBLE_FRAMES;
    const frame = side === 1 ? step : (art.TUMBLE_FRAMES - step) % art.TUMBLE_FRAMES;
    return { transform: [{ translateX: -frame * FOOD }] };
  });
  return (
    <Animated.View style={[styles.layer, styles.clip, { width: FOOD, height: FOOD }, body]}>
      <Animated.View style={spin}>
        <Image source={{ uri }} style={styles.strip} tintColor={colors.accent} fadeDuration={0} />
      </Animated.View>
    </Animated.View>
  );
}

function Drop({ vx, vy, clock }: { vx: number; vy: number; clock: SharedValue<number> }) {
  const colors = useColors();
  const style = useAnimatedStyle(() => {
    const t = (clock.value % EVERY) - SPLASH_AT;
    const y = SOUP_Y - 2 + vy * t + (GRAVITY * t * t) / 2;
    return {
      opacity: t > 0 && y < SOUP_Y ? 1 : 0,
      transform: [
        { translateX: WIDTH / 2 + vx * (0.25 + t) },
        { translateY: Math.min(y, SOUP_Y) },
      ],
    };
  });
  return <Animated.View style={[styles.layer, styles.drop, { backgroundColor: colors.accent }, style]} />;
}

const styles = StyleSheet.create({
  clip: {
    overflow: 'hidden',
  },
  layer: {
    position: 'absolute',
  },
  pot: {
    transformOrigin: 'bottom',
  },
  potSize: {
    width: POT.w,
    height: POT.h,
  },
  fire: {
    width: FIRE.w * FIRE.frames,
    height: FIRE.h,
  },
  strip: {
    width: FOOD * art.TUMBLE_FRAMES,
    height: FOOD,
  },
  drop: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
});
