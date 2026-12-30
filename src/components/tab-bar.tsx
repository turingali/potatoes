import { Image } from 'expo-image';
import { useGlobalSearchParams, usePathname } from 'expo-router';
import type { TabTriggerSlotProps } from 'expo-router/ui';
import { Children, useEffect, type ReactNode } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { faded, spacing } from '@/constants/theme';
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

import { MarkerLine } from './hand-tabs';
import { JustLogged } from './just-logged';
import { Plate, PLATE } from './plate';

const BAR_HEIGHT = 60;
/** The plate is taller than the row of tabs: it hangs this far below it, and rises above it. */
const PLATE_DROP = spacing.sm;
const PLATE_TOP = PLATE - PLATE_DROP;
/** Between the plate and a message, above or beside it. */
const GAP = spacing.sm;
const MAX_WIDTH = 480;
const ICON = 27;

const ICONS = {
  meal: require('@/assets/tabs/meal.png'),
  tavern: require('@/assets/tabs/tavern.png'),
  saved: require('@/assets/tabs/saved.png'),
  history: require('@/assets/tabs/history.png'),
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
 * Tab icons sitting right on the page, with a plate in the middle that logs a meal.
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

  // The tabs and the fade above them; also how far down they slide to clear the screen.
  const fade = bottom + BAR_HEIGHT + spacing.xl;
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
      <View pointerEvents="none" style={[styles.fade, { bottom: -bottom, height: fade }]} />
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

/** An icon, with a marker line that draws itself under it when its tab opens. The label is only read out. */
export function TabButton({ icon, label, isFocused, style: _style, ref: _ref, ...props }: TabButtonProps) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <Pressable
      {...props}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!isFocused }}
      style={({ pressed }) => [styles.tab, pressed && styles.pressed]}>
      <View style={styles.icon}>
        <Image source={ICONS[icon]} style={styles.picture} tintColor={isFocused ? colors.ink : colors.text} accessible={false} />
        {isFocused ? <MarkerLine /> : null}
      </View>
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
  // The page fades out before it reaches the tabs, so nothing shows behind or below them.
  fade: {
    position: 'absolute',
    left: 0,
    right: 0,
    backgroundImage: `linear-gradient(to bottom, ${colors.background}00 0px, ${colors.background} ${spacing.xl}px)`,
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
  icon: {
    paddingBottom: spacing.lg,
  },
  picture: {
    width: ICON,
    height: ICON,
  },
  pressed: {
    opacity: faded.pressed,
  },
}));
