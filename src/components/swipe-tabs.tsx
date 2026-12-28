import { createContext, use, useEffect, useState, type ReactElement } from 'react';
import { View } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { spacing } from '@/constants/theme';
import { themedStyles } from '@/lib/theme';

import { HandTabs, type HandTab } from './hand-tabs';
import { SLIDE, SwipePages } from './swipe-pages';

export type SwipeTab<K extends string> = HandTab<K> & { page: ReactElement };

type Props<K extends string> = {
  tabs: SwipeTab<K>[];
  selected: K;
  /** Called once the slide to another tab is over, whether tapped or swiped. */
  onSelect: (key: K) => void;
};

const SlideTo = createContext<(key: string) => void>(() => {});

/** For something on one page that opens another, as quickly as tapping its tab. */
export const useSlideToTab = () => use(SlideTo);

/**
 * A whole screen of tabs you can tap or swipe between. The tabs stay at the top; each page fills
 * the rest and does its own scrolling.
 */
export function SwipeTabs<K extends string>({ tabs, selected, onSelect }: Props<K>) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  // The slide starts from here, so it never waits for the screen to redraw around the new tab.
  const [shown, setShown] = useState(selected);
  const [was, setWas] = useState(selected);
  if (was !== selected) {
    setWas(selected);
    setShown(selected);
  }
  const index = tabs.findIndex((t) => t.key === shown);
  const position = useSharedValue(index);
  useEffect(() => {
    if (shown === selected) return;
    const timer = setTimeout(() => onSelect(shown), SLIDE.duration);
    return () => clearTimeout(timer);
  }, [shown, selected, onSelect]);

  return (
    <View style={[styles.screen, { paddingTop: insets.top + spacing.sm }]}>
      <HandTabs<K> tabs={tabs} selected={shown} onSelect={setShown} position={position} />
      <SlideTo value={setShown as (key: string) => void}>
        <SwipePages index={index} onIndexChange={(i) => setShown(tabs[i].key)} position={position}>
          {tabs.map((t) => t.page)}
        </SwipePages>
      </SlideTo>
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
}));
