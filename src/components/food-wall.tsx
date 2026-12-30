import { format } from 'date-fns';
import { Image } from 'expo-image';
import { memo, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import type { WallFood } from '@/lib/food-wall';
import { layOut, type WallShape } from '@/lib/wall-layout';

type Props = {
  foods: WallFood[];
  shape: WallShape;
  /** More food is on its way. */
  growing: boolean;
  onOpen: (food: WallFood) => void;
};

const MOST_ZOOM = 7;
/** Foods are loaded this big and drawn smaller, so they're still sharp zoomed in. Smaller when there are many, to fit in memory. */
const boxFor = (count: number) => (count > 2000 ? 32 : count > 800 ? 44 : count > 250 ? 64 : 110);
const MOST_SLIDING = 150;
/** Easy to tap, however small. */
const FINGER = 18;

/** The same small turn and size for a food every time, so a wall looks thrown together but stays put. */
const chance = (id: number, salt: number) => {
  const n = Math.sin(id * 12.9898 + salt * 78.233) * 43758.5453;
  return n - Math.floor(n);
};

/** Every food at once. Pinch to look closer, drag to move around, tap one to open it. */
export function FoodWall({ foods, shape, growing, onOpen }: Props) {
  const [area, setArea] = useState({ width: 0, height: 0 });
  const { width, height } = area;
  const { spots, size } = useMemo(() => layOut(foods.length, shape, width, height), [foods.length, shape, width, height]);
  // A big wall that keeps growing would never stop moving.
  const slides = !useReducedMotion() && !(growing && foods.length > MOST_SLIDING);
  const box = boxFor(foods.length);

  const zoom = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);

  // A new shape is shown whole.
  useEffect(() => {
    for (const [value, rest] of [[zoom, 1], [x, 0], [y, 0]] as const) value.set(withTiming(rest));
  }, [shape, zoom, x, y]);

  const moveTo = (toX: number, toY: number, toZoom: number) => {
    'worklet';
    const roomX = (width * (toZoom - 1)) / 2;
    const roomY = (height * (toZoom - 1)) / 2;
    zoom.set(toZoom);
    x.set(Math.min(roomX, Math.max(-roomX, toX)));
    y.set(Math.min(roomY, Math.max(-roomY, toY)));
  };

  const open = (atX: number, atY: number, zoomed: number) => {
    let nearest = -1;
    let least = Math.max(size * 0.6, FINGER / zoomed);
    spots.forEach((spot, i) => {
      const away = Math.hypot(spot.x - atX, spot.y - atY);
      if (away < least) {
        nearest = i;
        least = away;
      }
    });
    if (foods[nearest]) onOpen(foods[nearest]);
  };

  const pinch = usePinchGesture({
    onUpdate: (e) => {
      const to = Math.min(MOST_ZOOM, Math.max(1, zoom.get() * e.scaleChange));
      const grown = to / zoom.get();
      // What's between the fingers stays between them.
      const fromX = e.focalX - width / 2;
      const fromY = e.focalY - height / 2;
      moveTo(fromX - (fromX - x.get()) * grown, fromY - (fromY - y.get()) * grown, to);
    },
  });
  const pan = usePanGesture({
    minDistance: 8,
    averageTouches: true,
    onUpdate: (e) => {
      moveTo(x.get() + e.changeX, y.get() + e.changeY, zoom.get());
    },
  });
  const tap = useTapGesture({
    maxDistance: 8,
    onActivate: (e) => {
      scheduleOnRN(open, (e.x - width / 2 - x.get()) / zoom.get(), (e.y - height / 2 - y.get()) / zoom.get(), zoom.get());
    },
  });
  const gesture = useSimultaneousGestures(pinch, pan, tap);

  const camera = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: zoom.get() }],
  }));

  return (
    <GestureDetector gesture={gesture}>
      <View
        style={styles.wall}
        onLayout={(e) => setArea({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}>
        <Animated.View style={[styles.middle, camera]}>
          {foods.map((food, i) =>
            spots[i] ? <Piece key={food.id} food={food} x={spots[i].x} y={spots[i].y} size={size} box={box} slides={slides} onOpen={onOpen} /> : null,
          )}
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

type PieceProps = { food: WallFood; x: number; y: number; size: number; box: number; slides: boolean; onOpen: (food: WallFood) => void };

/** One food. It pops up where it belongs, and slides when that changes. */
const Piece = memo(function Piece({ food, x, y, size, box, slides, onOpen }: PieceProps) {
  const reduceMotion = useReducedMotion();
  const scale = (size * (0.85 + chance(food.id, 1) * 0.35)) / box;
  const turn = (chance(food.id, 2) - 0.5) * 28;
  return (
    <Animated.View
      accessible
      accessibilityRole="imagebutton"
      accessibilityLabel={`Food from ${format(food.taken, 'd MMMM yyyy')}`}
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={() => onOpen(food)}
      style={[
        styles.piece,
        {
          width: box,
          height: box,
          left: -box / 2,
          top: -box / 2,
          transform: [{ translateX: x }, { translateY: y }, { rotate: `${turn}deg` }, { scale }],
          transitionProperty: 'transform',
          transitionDuration: slides ? 500 : 0,
          transitionTimingFunction: 'ease-out',
        },
      ]}>
      <Animated.View
        style={[
          styles.fill,
          reduceMotion ? null : { animationName: { from: { transform: [{ scale: 0 }] } }, animationDuration: 350, animationTimingFunction: 'ease-out' },
        ]}>
        <Image source={{ uri: food.uri }} style={styles.fill} contentFit="contain" cachePolicy="memory" accessible={false} />
      </Animated.View>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  wall: {
    flex: 1,
    overflow: 'hidden',
  },
  middle: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    width: 0,
    height: 0,
  },
  piece: {
    position: 'absolute',
  },
  fill: {
    flex: 1,
  },
});
