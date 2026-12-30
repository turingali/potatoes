import { useEffect, useRef, useState, type ComponentRef, type ReactElement, type ReactNode } from 'react';
import { Pressable, RefreshControl, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedRef,
  useAnimatedStyle,
  useReducedMotion,
  useScrollOffset,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { faded, radius, spacing } from '@/constants/theme';
import { useHideTabBarOnScroll } from '@/lib/hide-on-scroll';
import { themedStyles, useColors } from '@/lib/theme';

import { AppText } from './app-text';
import { Skeleton } from './skeleton';
import { useTabBarSpace } from './tab-bar';

/** The space a picture may fill. */
export type Room = { width: number; height: number };

export type ShelfFood = {
  key: string;
  name: string;
  /** The one line under its name. */
  detail?: ReactNode;
  picture: (room: Room) => ReactElement;
  onOpen: () => void;
  /** What holding it does; `label` says it to a screen reader. */
  hold?: { label: string; onHold: () => void };
  accessibilityLabel: string;
};

const COLUMNS = 4;
const SMALL_HEIGHT = 60;
/** The name and the line under it. */
const WORDS = 48;
const FLIGHT = { duration: 380, easing: Easing.bezier(0.2, 0.9, 0.25, 1) };

/** Where the small picture was, seen from the middle of the big one. */
type From = { x: number; y: number; scale: number };

function useRooms(): { big: Room; small: Room } {
  const { width, height } = useWindowDimensions();
  return {
    big: { width: Math.min(width - spacing.xxl * 2, 320), height: Math.min(Math.max(height * 0.28, 150), 250) },
    small: { width: Math.floor((Math.min(width, 600) - spacing.xl * 2 - spacing.lg * (COLUMNS - 1)) / COLUMNS), height: SMALL_HEIGHT },
  };
}

type ScreenProps = { refreshing: boolean; onRefresh: () => void };

/** One dish big, with its name, and the rest small below. Tap a small one to bring it up; tap the big one to open it. */
export function FoodShelf({ foods, note, ...screen }: ScreenProps & { foods: ShelfFood[]; note?: string }) {
  const { big, small } = useRooms();
  const stage = useRef<ComponentRef<typeof View>>(null);
  const [picked, setPicked] = useState<{ key: string; from?: From } | null>(null);
  // The first one until you pick, and again if the one you picked is gone.
  const shown = foods.find((f) => f.key === picked?.key) ?? foods[0];

  const pick = (key: string, spot: ComponentRef<typeof View> | null) => {
    if (key === shown.key) return;
    if (!spot || !stage.current) return setPicked({ key });
    spot.measureInWindow((x, y, width, height) => {
      stage.current?.measureInWindow((bx, by, bw, bh) => {
        // The big one may be drawn smaller, after scrolling. The way up is measured in its own size.
        const drawn = bw / big.width || 1;
        setPicked({
          key,
          from: {
            x: (x + width / 2 - bx - bw / 2) / drawn,
            y: (y + height / 2 - by - bh / 2) / drawn,
            scale: small.width / bw,
          },
        });
      });
    });
  };

  return (
    <ShelfScreen
      {...screen}
      shrinks={shrinkOf(big)}
      top={(scrolled) => (
        <Pressable
          onPress={shown.onOpen}
          onLongPress={shown.hold?.onHold}
          accessibilityRole="button"
          accessibilityLabel={shown.accessibilityLabel}
          accessibilityHint="Opens it"
          accessibilityActions={shown.hold && [{ name: 'longpress', label: shown.hold.label }]}
          onAccessibilityAction={(e) => e.nativeEvent.actionName === 'longpress' && shown.hold?.onHold()}
          style={({ pressed }) => [styles.stage, pressed && styles.pressed]}>
          <Shrinking room={big} scrolled={scrolled}>
            <View ref={stage} collapsable={false} style={[styles.picture, big]}>
              <Arriving key={shown.key} from={shown.key === picked?.key ? picked.from : undefined}>
                {shown.picture(big)}
              </Arriving>
            </View>
          </Shrinking>
          <View style={styles.words}>
            <AppText variant="heading" numberOfLines={1} maxFontSizeMultiplier={1.3}>
              {shown.name}
            </AppText>
            {typeof shown.detail === 'string' ? (
              <AppText variant="caption" color="textSecondary" numberOfLines={1} maxFontSizeMultiplier={1.3}>
                {shown.detail}
              </AppText>
            ) : (
              shown.detail
            )}
          </View>
        </Pressable>
      )}>
      {foods.length > 1 ? (
        <View style={styles.grid}>
          {foods.map((food) => (
            <Small key={food.key} food={food} room={small} picked={food.key === shown.key} onPick={pick} />
          ))}
        </View>
      ) : null}
      {note ? (
        <AppText variant="caption" color="textSecondary" style={styles.note}>
          {note}
        </AppText>
      ) : null}
    </ShelfScreen>
  );
}

type SmallProps = {
  food: ShelfFood;
  room: Room;
  picked: boolean;
  onPick: (key: string, spot: ComponentRef<typeof View> | null) => void;
};

function Small({ food, room, picked, onPick }: SmallProps) {
  const spot = useRef<ComponentRef<typeof View>>(null);
  return (
    <Pressable
      ref={spot}
      onPress={() => onPick(food.key, spot.current)}
      onLongPress={food.hold?.onHold}
      hitSlop={spacing.sm}
      accessibilityRole="button"
      accessibilityState={{ selected: picked }}
      accessibilityLabel={food.accessibilityLabel}
      accessibilityHint="Shows it at the top"
      accessibilityActions={food.hold && [{ name: 'longpress', label: food.hold.label }]}
      onAccessibilityAction={(e) => e.nativeEvent.actionName === 'longpress' && food.hold?.onHold()}
      style={({ pressed }) => [styles.picture, room, picked && styles.up, pressed && styles.pressed]}>
      {food.picture(room)}
    </Pressable>
  );
}

/** How much the big picture gives up to the small ones once they're scrolled. */
const shrinkOf = (room: Room) => Math.round(room.height * 0.45);

/** Keeps the big picture whole while the top of its place scrolls away. */
function Shrinking({ room, scrolled, children }: { room: Room; scrolled: SharedValue<number>; children: ReactNode }) {
  const most = shrinkOf(room);
  const style = useAnimatedStyle(() => ({
    transform: [{ scale: 1 - Math.min(Math.max(scrolled.get(), 0), most) / room.height }],
  }));
  return <Animated.View style={[styles.fromBottom, style]}>{children}</Animated.View>;
}

/** The big picture, growing out of the small one that was tapped. */
function Arriving({ from, children }: { from?: From; children: ReactNode }) {
  const reduceMotion = useReducedMotion();
  const flies = from !== undefined && !reduceMotion;
  const there = useSharedValue(flies ? 0 : 1);
  useEffect(() => {
    if (flies) there.set(withTiming(1, FLIGHT));
  }, [flies, there]);
  const style = useAnimatedStyle(() => {
    const left = 1 - there.get();
    return {
      transform: [
        { translateX: (from?.x ?? 0) * left },
        { translateY: (from?.y ?? 0) * left },
        { scale: 1 - (1 - (from?.scale ?? 1)) * left },
      ],
    };
  });
  return <Animated.View style={style}>{children}</Animated.View>;
}

/** The same shape in grey while the food loads. */
export function FoodShelfSkeleton(screen: ScreenProps) {
  const { big, small } = useRooms();
  return (
    <ShelfScreen
      {...screen}
      top={() => (
        <View style={styles.stage}>
          <View style={[styles.picture, big]}>
            <Skeleton width={big.height} height={big.height} rounded={radius.pill} />
          </View>
          <View style={styles.words}>
            <Skeleton width={140} height={18} />
          </View>
        </View>
      )}>
      <View style={styles.grid}>
        {Array.from({ length: COLUMNS * 2 }, (_, i) => (
          <View key={i} style={[styles.picture, small]}>
            <Skeleton width={small.height} height={small.height} rounded={radius.pill} />
          </View>
        ))}
      </View>
    </ShelfScreen>
  );
}

type ShelfScreenProps = ScreenProps & {
  /** Stays in view while the rest scrolls under it. */
  top?: (scrolled: SharedValue<number>) => ReactNode;
  /** How much of `top` scrolls away before it stays. */
  shrinks?: number;
  children: ReactNode;
};

/** One tab's scrolling page, with pull to refresh. */
export function ShelfScreen({ top, shrinks = 0, children, refreshing, onRefresh }: ShelfScreenProps) {
  const themed = useStyles();
  const colors = useColors();
  const tabBarSpace = useTabBarSpace();
  const hideTabBar = useHideTabBarOnScroll();
  const list = useAnimatedRef<Animated.ScrollView>();
  const scrolled = useScrollOffset(list);
  const stay = useAnimatedStyle(() => ({ transform: [{ translateY: Math.max(0, scrolled.get() - shrinks) }] }));
  return (
    <Animated.ScrollView
      {...hideTabBar}
      ref={list}
      // The top is drawn away from where it's laid out, so it must not be dropped as out of view.
      removeClippedSubviews={false}
      contentContainerStyle={{ paddingBottom: tabBarSpace }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.textSecondary} />}>
      {top ? <Animated.View style={[themed.top, stay]}>{top(scrolled)}</Animated.View> : null}
      <View style={styles.rest}>{children}</View>
    </Animated.ScrollView>
  );
}

const useStyles = themedStyles((colors) => ({
  // Over the list, which scrolls under it. A picture on its way up is in front too.
  top: {
    zIndex: 1,
    backgroundColor: colors.background,
  },
}));

const styles = StyleSheet.create({
  rest: {
    padding: spacing.lg,
  },
  fromBottom: {
    transformOrigin: 'bottom',
  },
  stage: {
    alignItems: 'center',
    gap: spacing.md,
    paddingTop: spacing.lg,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  picture: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  words: {
    alignSelf: 'stretch',
    minHeight: WORDS,
    alignItems: 'center',
    gap: spacing.xs,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignSelf: 'center',
    columnGap: spacing.lg,
    rowGap: spacing.xl,
    paddingHorizontal: spacing.sm,
  },
  up: {
    opacity: faded.off / 2,
  },
  pressed: {
    opacity: faded.pressed,
  },
  note: {
    marginTop: spacing.xl,
    textAlign: 'center',
  },
});
