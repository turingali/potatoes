import { format } from 'date-fns';
import { Image } from 'expo-image';
import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { useColors } from '@/lib/theme';
import type { WallFood } from '@/lib/food-wall';
import { arrange, furthest, onTop, tossed, type Bar, type WallShape } from '@/lib/wall-layout';

type Props = {
  foods: WallFood[];
  shape: WallShape;
  /** More food is on its way. */
  growing: boolean;
  onOpen: (food: WallFood) => void;
  /** Dropped at this place on the pile. See Place. */
  onMove: (food: WallFood, x: number, y: number) => void;
};

const MOST_ZOOM = 7;
/** Foods are loaded this big and drawn smaller, so they're still sharp zoomed in. Smaller when there are many, to fit in memory. */
const boxFor = (count: number) => (count > 2000 ? 32 : count > 800 ? 44 : count > 250 ? 64 : 110);
const MOST_SLIDING = 150;
/** Easy to tap, however small. */
const FINGER = 18;

/**
 * Every food at once. Pinch to look closer, then drag to move around. Tap a food to open it. On a pile
 * that's shown whole, dragging a food moves it.
 */
export function FoodWall({ foods, shape, growing, onOpen, onMove }: Props) {
  const [area, setArea] = useState({ width: 0, height: 0 });
  const { width, height } = area;
  const { spots, size, behind } = useMemo(() => arrange(foods, shape, width, height), [foods, shape, width, height]);
  // Android only takes small whole numbers here, so not the times themselves.
  const ranks = useMemo(() => new Map(foods.filter((f) => f.place).sort(onTop).map((f, i) => [f.id, i + 1])), [foods]);
  const movable = shape === 'pile' && !growing;
  // A big wall that keeps growing would never stop moving.
  const slides = !useReducedMotion() && !(growing && foods.length > MOST_SLIDING);
  const box = boxFor(foods.length);

  const zoom = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);

  /** The food under the finger. It's drawn again on top, and hidden in the pile once that's there. */
  const [held, setHeld] = useState<{ food: WallFood; covered: boolean } | null>(null);
  const inHand = useRef<WallFood>(undefined);
  const holding = useSharedValue(false);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);
  const heldX = useSharedValue(0);
  const heldY = useSharedValue(0);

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

  const nearestTo = (atX: number, atY: number, zoomed: number) => {
    'worklet';
    let nearest = -1;
    let least = Math.max(size * 0.6, FINGER / zoomed);
    for (let i = 0; i < spots.length; i++) {
      const away = Math.hypot(spots[i].x - atX, spots[i].y - atY);
      if (away < least) {
        nearest = i;
        least = away;
      }
    }
    return nearest;
  };

  const open = (atX: number, atY: number, zoomed: number) => {
    const food = foods[nearestTo(atX, atY, zoomed)];
    if (food) onOpen(food);
  };

  const pickUp = (i: number) => {
    inHand.current = foods[i];
    if (foods[i]) setHeld({ food: foods[i], covered: false });
  };
  const drop = (toX: number, toY: number) => {
    setHeld(null);
    if (inHand.current) onMove(inHand.current, toX / width, toY / height);
    inHand.current = undefined;
  };

  const pinch = usePinchGesture({
    onUpdate: (e) => {
      if (holding.get()) return;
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
    onActivate: (e) => {
      if (!movable || zoom.get() > 1 || e.numberOfPointers > 1) return;
      const i = nearestTo(e.x - e.translationX - width / 2, e.y - e.translationY - height / 2, 1);
      if (i < 0) return;
      startX.set(spots[i].x);
      startY.set(spots[i].y);
      heldX.set(spots[i].x);
      heldY.set(spots[i].y);
      holding.set(true);
      scheduleOnRN(pickUp, i);
    },
    onUpdate: (e) => {
      if (!holding.get()) {
        moveTo(x.get() + e.changeX, y.get() + e.changeY, zoom.get());
        return;
      }
      // It stays whole, however far the finger goes.
      const farX = furthest(width, size);
      const farY = furthest(height, size);
      heldX.set(Math.min(farX, Math.max(-farX, startX.get() + e.translationX)));
      heldY.set(Math.min(farY, Math.max(-farY, startY.get() + e.translationY)));
    },
    onFinalize: () => {
      if (!holding.get()) return;
      holding.set(false);
      scheduleOnRN(drop, heldX.get(), heldY.get());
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
          <ShapeBehind bars={behind} />
          {foods.map((food, i) =>
            spots[i] ? (
              <Piece
                key={food.id}
                food={food}
                x={spots[i].x}
                y={spots[i].y}
                size={size}
                box={box}
                slides={slides && !(shape === 'pile' && food.place)}
                rank={shape === 'pile' ? (ranks.get(food.id) ?? 0) : 0}
                hidden={held?.food.id === food.id && held.covered}
                onOpen={onOpen}
              />
            ) : null,
          )}
          {held ? (
            <Held x={heldX} y={heldY} rank={foods.length + 1}>
              <View style={looks(held.food.id, box, size)}>
                <Image
                  source={{ uri: held.food.uri }}
                  style={styles.fill}
                  contentFit="contain"
                  cachePolicy="memory"
                  accessible={false}
                  onDisplay={() => setHeld((now) => now && { ...now, covered: true })}
                />
              </View>
            </Held>
          ) : null}
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

/** What a small wall is meant to look like. `color` is for a page that isn't the usual one. */
export function ShapeBehind({ bars, color }: { bars: Bar[]; color?: string }) {
  const colors = useColors();
  return bars.map(({ x, y, width, height }) => (
    // A hair taller, so no line shows between two rows.
    <View key={`${x} ${y}`} style={[styles.bar, { left: x, top: y, width, height: height + 0.5, backgroundColor: color ?? colors.accentSoft }]} />
  ));
}

function Held({ x, y, rank, children }: { x: SharedValue<number>; y: SharedValue<number>; rank: number; children: ReactNode }) {
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }, { translateY: y.get() }] }));
  return <Animated.View style={[styles.held, { zIndex: rank }, style]}>{children}</Animated.View>;
}

/** A food's own box around its middle, turned and sized. */
function looks(id: number, box: number, size: number) {
  const { bigger, turn } = tossed(id);
  return {
    position: 'absolute',
    width: box,
    height: box,
    left: -box / 2,
    top: -box / 2,
    transform: [{ rotate: `${turn}deg` }, { scale: (size * bigger) / box }],
  } as const;
}

type PieceProps = {
  food: WallFood;
  x: number;
  y: number;
  size: number;
  box: number;
  slides: boolean;
  /** Higher ones are on top. */
  rank: number;
  hidden: boolean;
  onOpen: (food: WallFood) => void;
};

/** One food. It pops up where it belongs, and slides when that changes. */
const Piece = memo(function Piece({ food, x, y, size, box, slides, rank, hidden, onOpen }: PieceProps) {
  const reduceMotion = useReducedMotion();
  const look = looks(food.id, box, size);
  return (
    <Animated.View
      accessible
      accessibilityRole="imagebutton"
      accessibilityLabel={`Food from ${format(food.taken, 'd MMMM yyyy')}`}
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={() => onOpen(food)}
      style={[
        look,
        {
          zIndex: rank,
          opacity: hidden ? 0 : 1,
          transform: [{ translateX: x }, { translateY: y }, ...look.transform],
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
  bar: {
    position: 'absolute',
  },
  held: {
    position: 'absolute',
  },
  fill: {
    flex: 1,
  },
});
