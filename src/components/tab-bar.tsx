import { Image } from 'expo-image';
import { useGlobalSearchParams, usePathname } from 'expo-router';
import type { TabTriggerSlotProps } from 'expo-router/ui';
import { Children, useEffect, type ReactNode } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { faded, iconSize, palettes, radius, size, spacing } from '@/constants/theme';
import {
  messageShown,
  showTabBar,
  tabBarHidden,
  useKeepTabBarForScreenReaders,
  useRoomForMessage,
  useSqueezed,
  useTabBarHidden,
} from '@/lib/hide-on-scroll';
import { useJustLogged } from '@/lib/log-again';
import { mealTypeForTime, toDayParam } from '@/lib/meals';
import { useRouter } from '@/lib/navigation';
import { themedStyles, useColors } from '@/lib/theme';

import { JustLogged } from './just-logged';

const BAR_HEIGHT = size.control + spacing.sm * 2;
const GAP = spacing.sm;
const MAX_WIDTH = 480;

const ICONS = {
  meal: {
    outline: require('@/assets/orchard/meal.png'),
    selected: require('@/assets/orchard/meal-selected.png'),
  },
  tavern: {
    outline: require('@/assets/orchard/tavern.png'),
    selected: require('@/assets/orchard/tavern-selected.png'),
  },
  saved: {
    outline: require('@/assets/orchard/saved.png'),
    selected: require('@/assets/orchard/saved-selected.png'),
  },
  history: {
    outline: require('@/assets/orchard/history.png'),
    selected: require('@/assets/orchard/history-selected.png'),
  },
};

function useBarBottom() {
  const insets = useSafeAreaInsets();
  return Math.max(insets.bottom, spacing.md) + spacing.sm;
}

/** Bottom padding a scrolling tab screen needs so its last row clears the bar. */
export function useTabBarSpace() {
  return useBarBottom() + BAR_HEIGHT + spacing.lg;
}

export function TabBar({ children }: { children?: ReactNode }) {
  const styles = useStyles();
  const bottom = useBarBottom();
  const width = Math.min(useWindowDimensions().width - spacing.lg * 2, MAX_WIDTH);
  const tabs = Children.toArray(children);
  const middle = Math.ceil(tabs.length / 2);
  const pathname = usePathname();
  const { date, tab } = useGlobalSearchParams<{ date?: string; tab?: string }>();
  useKeepTabBarForScreenReaders();
  useEffect(showTabBar, [pathname, date, tab]);
  const logged = useJustLogged();
  useRoomForMessage(!!logged);
  const squeezed = useSqueezed();
  const isSqueezed = useTabBarHidden() && !!logged;

  const away = bottom + BAR_HEIGHT + spacing.xl;
  const slide = useAnimatedStyle(() => ({
    transform: [{ translateY: tabBarHidden.get() * (1 - messageShown.get()) * away }],
  }));
  const tabsFade = useAnimatedStyle(() => ({ opacity: 1 - squeezed.get() }));
  const moveAdd = useAnimatedStyle(() => ({
    transform: [{ translateX: ((BAR_HEIGHT - width) / 2) * Math.min(1, squeezed.get() * 2) }],
  }));
  const side = (some: ReactNode[]) => (
    <Animated.View pointerEvents={isSqueezed ? 'none' : 'auto'} style={[styles.side, tabsFade]}>
      {some}
    </Animated.View>
  );

  return (
    <Animated.View pointerEvents="box-none" style={[styles.bar, { bottom }, slide]}>
      <View pointerEvents="box-none" style={[styles.stage, { width }]}>
        <View pointerEvents="box-none" style={styles.row} accessibilityRole="tablist">
          <Animated.View pointerEvents="none" style={[styles.surface, tabsFade]} />
          {side(tabs.slice(0, middle))}
          <Animated.View style={moveAdd}>
            <AddButton />
          </Animated.View>
          {side(tabs.slice(middle))}
        </View>
        <JustLogged logged={logged} width={width} height={BAR_HEIGHT} above={BAR_HEIGHT + GAP} beside={BAR_HEIGHT + GAP} />
      </View>
    </Animated.View>
  );
}

type TabButtonProps = TabTriggerSlotProps & { icon: keyof typeof ICONS; label: string };

export function TabButton({ icon, label, isFocused, style: _style, ref: _ref, ...props }: TabButtonProps) {
  const styles = useStyles();
  const colors = useColors();
  const picture = ICONS[icon];
  const lift = useAnimatedStyle(() => ({
    transform: [{ translateY: withTiming(isFocused ? -2 : 0, { duration: 160 }) }],
  }));
  return (
    <Pressable
      {...props}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!isFocused }}
      aria-selected={!!isFocused}
      style={({ pressed }) => [styles.tab, pressed && styles.pressed]}>
      <Animated.View style={[styles.content, lift]}>
        <Image
          source={isFocused ? picture.selected : picture.outline}
          style={styles.picture}
          tintColor={isFocused ? colors.text : colors.textSecondary}
          accessible={false}
        />
        {isFocused && <View style={styles.dot} />}
      </Animated.View>
    </Pressable>
  );
}

function AddButton() {
  const styles = useStyles();
  const router = useRouter();
  const pathname = usePathname();
  const { date } = useGlobalSearchParams<{ date?: string }>();

  const log = () =>
    router.push({
      pathname: '/log-meal',
      params: {
        // Today follows the day picked in the strip; the other tabs log to today.
        date: pathname === '/' && date ? date : toDayParam(new Date()),
        mealType: mealTypeForTime(new Date()),
      },
    });

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Log a meal"
      onPress={log}
      style={({ pressed }) => [styles.add, pressed && styles.pressed]}>
      <Image source={require('@/assets/orchard/plus.png')} tintColor={palettes.day.text} style={styles.picture} accessible={false} />
    </Pressable>
  );
}

const useStyles = themedStyles((colors) => ({
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    justifyContent: 'center',
  },
  surface: {
    position: 'absolute',
    left: 0,
    right: 0,
    backgroundColor: colors.surface,
    height: BAR_HEIGHT,
    borderRadius: radius.pill,
    boxShadow: `0 5px 18px ${colors.shadow}24`,
  },
  stage: {
    height: BAR_HEIGHT * 2 + GAP,
    justifyContent: 'flex-end',
  },
  row: {
    height: BAR_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    gap: spacing.sm,
  },
  side: {
    flex: 1,
    height: BAR_HEIGHT,
    flexDirection: 'row',
  },
  add: {
    width: size.control,
    height: size.control,
    borderRadius: radius.pill,
    backgroundColor: colors.sunshine,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    alignItems: 'center',
  },
  dot: {
    position: 'absolute',
    bottom: -spacing.sm,
    width: spacing.xs,
    height: spacing.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.text,
  },
  picture: {
    width: iconSize.lg,
    height: iconSize.lg,
  },
  pressed: {
    opacity: faded.pressed,
  },
}));
