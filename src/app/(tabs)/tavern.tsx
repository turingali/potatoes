import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { BackHandler, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BoardTabs } from '@/components/board-tabs';
import { SwipePages } from '@/components/swipe-pages';
import { useTabBarSpace } from '@/components/tab-bar';
import { TavernFeed } from '@/components/tavern-feed';
import { spacing } from '@/constants/theme';
import { showTabBar } from '@/lib/hide-on-scroll';
import { themedStyles } from '@/lib/theme';

type TavernTab = 'everyone' | 'you';

const TABS: { key: TavernTab; label: string }[] = [
  { key: 'everyone', label: 'Everyone' },
  { key: 'you', label: 'My dishes' },
];

/**
 * The board: other cooks' dishes, and your own a tap or swipe away. A yellow note on the first
 * opens the second. The tab lives in the URL (?tab=you).
 */
export default function TavernScreen() {
  const styles = useStyles();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const tabBarSpace = useTabBarSpace();
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const mine = tab === 'you';

  const show = useCallback(
    (key: TavernTab) => {
      showTabBar();
      router.setParams({ tab: key === 'you' ? 'you' : undefined });
    },
    [router],
  );

  // Android's back button returns to everyone's dishes first.
  useFocusEffect(
    useCallback(() => {
      if (!mine) return;
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        show('everyone');
        return true;
      });
      return () => subscription.remove();
    }, [mine, show]),
  );

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <BoardTabs tabs={TABS} selected={mine ? 'you' : 'everyone'} onSelect={show} />
      <SwipePages index={mine ? 1 : 0} onIndexChange={(i) => show(TABS[i].key)}>
        <TavernFeed
          key="everyone"
          source={{ who: 'others' }}
          active={!mine}
          onOpenMine={() => show('you')}
          paddingTop={spacing.xl}
          paddingBottom={tabBarSpace}
          empty={{
            title: 'No dishes from others yet',
            description: 'When other cooks post, their dishes show up here.',
          }}
        />
        <TavernFeed
          key="you"
          source={{ who: 'mine' }}
          active={mine}
          paddingTop={spacing.xl}
          paddingBottom={tabBarSpace}
          empty={{
            title: 'You haven’t posted yet',
            description: 'Made something good? Show it off.',
            action: { label: 'Post a dish', onPress: () => router.push('/post-dish') },
          }}
        />
      </SwipePages>
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
}));
