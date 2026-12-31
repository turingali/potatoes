import { Image } from 'expo-image';
import { useGlobalSearchParams, usePathname } from 'expo-router';
import type { TabTriggerSlotProps } from 'expo-router/ui';
import { Children, use, useEffect, type ReactNode } from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { faded, fonts, spacing } from '@/constants/theme';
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
import { ThemeContext, themedStyles, useColors } from '@/lib/theme';

import { JustLogged } from './just-logged';
import { Plate, PLATE } from './plate';

const BAR_HEIGHT = 60;
/** The plate is taller than the row of tabs: it hangs this far below it, and rises above it. */
const PLATE_DROP = spacing.sm;
const PLATE_TOP = PLATE - PLATE_DROP;
/** Between the plate and a message, above or beside it. */
const GAP = spacing.sm;
const MAX_WIDTH = 480;
const ICON = 25;

const ICONS = {
  meal: {
    outline: require('@/assets/orchard/meal.png'),
    day: require('@/assets/orchard/meal-selected.png'),
    dark: require('@/assets/orchard/meal-night.png'),
  },
  tavern: {
    outline: require('@/assets/orchard/tavern.png'),
    day: require('@/assets/orchard/tavern-selected.png'),
    dark: require('@/assets/orchard/tavern-night.png'),
  },
  saved: {
    outline: require('@/assets/orchard/saved.png'),
    day: require('@/assets/orchard/saved-selected.png'),
    dark: require('@/assets/orchard/saved-night.png'),
  },
  history: {
    outline: require('@/assets/orchard/history.png'),
    day: require('@/assets/orchard/history-selected.png'),
    dark: require('@/assets/orchard/history-night.png'),
  },
};

function useBarBottom() {
  const insets = useSafeAreaInsets();
  return Math.max(insets.bottom, spacing.md) + spacing.sm;
}

/** Bottom padding a scrolling tab screen needs so its last row clears the plate. */
export function useTabBarSpace() {
  return useBarBottom() + PLATE_TOP + spacing.lg;
}

/**
 * Tabs with a raised plate in the middle that logs a meal.
 * Scrolling down hides them; scrolling up, or going to another screen, tab or day, brings them back.
 * While there's a message, only a small plate stays instead and the message moves in beside it.
 * Receives TabList's props via `asChild`; children are the triggers.
 */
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

  const away = bottom + PLATE_TOP + spacing.xl;
  const slide = useAnimatedStyle(() => ({
    transform: [{ translateY: tabBarHidden.get() * (1 - messageShown.get()) * away }],
  }));
  const tabsFade = useAnimatedStyle(() => ({ opacity: 1 - squeezed.get() }));
  const plate = useAnimatedStyle(() => {
    const small = squeezed.get();
    return {
      transform: [
        { translateX: ((BAR_HEIGHT - width) / 2) * small },
        { translateY: (PLATE_TOP - PLATE / 2 - BAR_HEIGHT / 2) * small },
        { scale: 1 - (1 - BAR_HEIGHT / PLATE) * small },
      ],
    };
  });
  const side = (some: ReactNode[]) => (
    <Animated.View pointerEvents={isSqueezed ? 'none' : 'auto'} style={[styles.side, tabsFade]}>
      {some}
    </Animated.View>
  );

  return (
    <Animated.View pointerEvents="box-none" style={[styles.bar, { bottom }, slide]}>
      <Animated.View pointerEvents="none" style={[styles.surface, { bottom: -bottom, height: bottom + BAR_HEIGHT }, tabsFade]} />
      {/* Tall enough for the message above the plate: Android ignores touches outside a parent. */}
      <View pointerEvents="box-none" style={[styles.stage, { width }]}>
        <View pointerEvents="box-none" style={styles.row} accessibilityRole="tablist">
          {side(tabs.slice(0, middle))}
          <Animated.View style={[styles.plate, plate]}>
            <AddButton />
          </Animated.View>
          {side(tabs.slice(middle))}
        </View>
        <JustLogged logged={logged} width={width} height={BAR_HEIGHT} above={PLATE_TOP + GAP} beside={BAR_HEIGHT + GAP} />
      </View>
    </Animated.View>
  );
}

type TabButtonProps = TabTriggerSlotProps & { icon: keyof typeof ICONS; label: string };

export function TabButton({ icon, label, isFocused, style: _style, ref: _ref, ...props }: TabButtonProps) {
  const styles = useStyles();
  const colors = useColors();
  const theme = use(ThemeContext);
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
      style={({ pressed }) => [styles.tab, pressed && styles.pressed]}>
      <Animated.View style={[styles.content, lift]}>
        <Image
          source={isFocused ? picture[theme] : picture.outline}
          style={styles.picture}
          tintColor={isFocused ? undefined : colors.textSecondary}
          accessible={false}
        />
        <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.label, isFocused && styles.selected]}>
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

/** The plate always logs a meal, whichever tab you're on. */
function AddButton() {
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

  return <Plate onPress={log} />;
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
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    boxShadow: `0 -2px 12px ${colors.shadow}14`,
  },
  stage: {
    height: PLATE_TOP + GAP + BAR_HEIGHT,
    justifyContent: 'flex-end',
  },
  row: {
    height: PLATE_TOP,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
  },
  side: {
    flex: 1,
    height: BAR_HEIGHT,
    flexDirection: 'row',
  },
  plate: {
    marginBottom: -PLATE_DROP,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    alignItems: 'center',
    gap: spacing.xs,
    maxWidth: '100%',
  },
  label: {
    fontFamily: fonts.sansSemiBold,
    fontSize: 11,
    lineHeight: 14,
    color: colors.textSecondary,
  },
  selected: {
    color: colors.accent,
  },
  picture: {
    width: ICON,
    height: ICON,
  },
  pressed: {
    opacity: faded.pressed,
  },
}));
