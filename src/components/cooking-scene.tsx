import { Image, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';

import { CAULDRON, FIRE_STRIP, TUMBLE_FRAMES, TUMBLE_STRIPS } from '@/lib/food-sprites';

import { crispPixel } from './food-icon';

// The world is measured in sprite pixels and seconds; y points down.
/** Wider than the panel on a phone, which trims it, so food flies in from the panel's edges. */
const WIDTH = 192;
const POT = { x: WIDTH / 2 - 24, y: 34, w: 48, h: 40 };
const FIRE = { y: 69, h: 14, frames: 4 };
const HEIGHT = FIRE.y + FIRE.h;
const FOOD = 24;
/** Where food disappears into the soup. */
const SOUP_Y = POT.y + 9;

const GRAVITY = 220;
/** Seconds between throws. */
const EVERY = 1.6;
const START = { x: -FOOD / 2, y: 40 };
const PEAK_Y = 14;

// Everything else about a throw follows from gravity.
const LIFT = Math.sqrt(2 * GRAVITY * (START.y - PEAK_Y));
const LAND_AT = LIFT / GRAVITY + Math.sqrt((2 * (SOUP_Y - PEAK_Y)) / GRAVITY);
const DRIFT = (WIDTH / 2 - START.x) / LAND_AT;
/** The food's underside touches the soup a little before its middle does. */
const SPLASH_AT = LIFT / GRAVITY + Math.sqrt((2 * (SOUP_Y - 9 - PEAK_Y)) / GRAVITY);

const DROPS = [
  { vx: -26, vy: -58 },
  { vx: -13, vy: -76 },
  { vx: 3, vy: -64 },
  { vx: 15, vy: -80 },
  { vx: 27, vy: -54 },
];
const STRIPS = Object.values(TUMBLE_STRIPS);

/**
 * Ingredients tumbling into a pot over a fire. One clock drives it all: each part works out where
 * it is from the time, on the UI thread, and moves in whole sprite pixels. Still under Reduce Motion.
 */
export function CookingScene() {
  const reduceMotion = useReducedMotion();
  const px = crispPixel(2);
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
    transform: [{ translateX: -(Math.floor(clock.value * 8) % FIRE.frames) * POT.w * px }],
  }));

  return (
    <View style={[styles.clip, { width: WIDTH * px, height: HEIGHT * px }]}>
      <View style={[styles.layer, styles.clip, { left: POT.x * px, top: FIRE.y * px, width: POT.w * px, height: FIRE.h * px }]}>
        <Animated.View style={fire}>
          <Image source={{ uri: FIRE_STRIP }} style={{ width: POT.w * FIRE.frames * px, height: FIRE.h * px }} fadeDuration={0} />
        </Animated.View>
      </View>
      <Animated.View style={[styles.layer, styles.pot, { left: POT.x * px, top: POT.y * px }, pot]}>
        <Image source={{ uri: CAULDRON }} style={{ width: POT.w * px, height: POT.h * px }} fadeDuration={0} />
      </Animated.View>
      {!reduceMotion && (
        <View style={[styles.layer, styles.clip, { left: 0, top: 0, width: WIDTH * px, height: SOUP_Y * px }]}>
          {STRIPS.map((uri, i) => (
            <Tossed key={i} uri={uri} turn={i} clock={clock} px={px} />
          ))}
          {DROPS.map((drop, i) => (
            <Drop key={i} {...drop} clock={clock} px={px} />
          ))}
        </View>
      )}
    </View>
  );
}

/** One food. They take turns, thrown from the left and the right alternately. */
function Tossed({ uri, turn, clock, px }: { uri: string; turn: number; clock: SharedValue<number>; px: number }) {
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
        { translateX: Math.round(x - FOOD / 2) * px },
        { translateY: Math.round(Math.min(y, SOUP_Y + FOOD) - FOOD / 2) * px },
      ],
    };
  });
  const spin = useAnimatedStyle(() => {
    const step = Math.floor((clock.value % EVERY) * 12) % TUMBLE_FRAMES;
    const frame = side === 1 ? step : (TUMBLE_FRAMES - step) % TUMBLE_FRAMES;
    return { transform: [{ translateX: -frame * FOOD * px }] };
  });
  return (
    <Animated.View style={[styles.layer, styles.clip, { width: FOOD * px, height: FOOD * px }, body]}>
      <Animated.View style={spin}>
        <Image source={{ uri }} style={{ width: FOOD * TUMBLE_FRAMES * px, height: FOOD * px }} fadeDuration={0} />
      </Animated.View>
    </Animated.View>
  );
}

function Drop({ vx, vy, clock, px }: { vx: number; vy: number; clock: SharedValue<number>; px: number }) {
  const style = useAnimatedStyle(() => {
    const t = (clock.value % EVERY) - SPLASH_AT;
    const y = SOUP_Y - 1 + vy * t + (GRAVITY * t * t) / 2;
    return {
      opacity: t > 0 && y < SOUP_Y ? 1 : 0,
      transform: [
        { translateX: Math.round(WIDTH / 2 + vx * (0.25 + t)) * px },
        { translateY: Math.round(Math.min(y, SOUP_Y)) * px },
      ],
    };
  });
  return <Animated.View style={[styles.layer, styles.drop, { width: 2 * px, height: 2 * px }, style]} />;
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
  drop: {
    // The soup's colour in the cauldron sprite.
    backgroundColor: '#E0702F',
  },
});
