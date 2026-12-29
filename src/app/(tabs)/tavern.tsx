import { useFocusEffect, useLocalSearchParams, useNavigation } from 'expo-router';
import { useCallback } from 'react';
import { BackHandler } from 'react-native';

import { SwipeTabs } from '@/components/swipe-tabs';
import { useTabBarSpace } from '@/components/tab-bar';
import { TavernFeed } from '@/components/tavern-feed';
import { spacing } from '@/constants/theme';
import { showTabBar } from '@/lib/hide-on-scroll';
import { useRouter } from '@/lib/navigation';

type TavernTab = 'everyone' | 'you';

/**
 * The board: other cooks' dishes, and your own a tap or swipe away. A note on the first
 * opens the second. The tab lives in the URL (?tab=you).
 */
export default function TavernScreen() {
  const router = useRouter();
  const navigation = useNavigation<{ setParams: (params: { tab?: string }) => void }>();
  const tabBarSpace = useTabBarSpace();
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const mine = tab === 'you';

  const show = useCallback(
    (key: TavernTab) => {
      showTabBar();
      // Not router's: that changes whichever screen is open by the time the slide ends.
      navigation.setParams({ tab: key === 'you' ? 'you' : undefined });
    },
    [navigation],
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
    <SwipeTabs<TavernTab>
      selected={mine ? 'you' : 'everyone'}
      onSelect={show}
      tabs={[
        {
          key: 'everyone',
          label: 'Everyone',
          page: (
            <TavernFeed
              source={{ who: 'others' }}
              active={!mine}
              mineTab="you"
              paddingTop={spacing.xl}
              paddingBottom={tabBarSpace}
              empty={{
                title: 'No dishes from others yet',
                description: 'When other cooks post, their dishes show up here.',
              }}
            />
          ),
        },
        {
          key: 'you',
          label: 'My dishes',
          action: { label: 'Post', hint: 'Post a dish', onPress: () => router.push('/post-dish') },
          page: (
            <TavernFeed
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
          ),
        },
      ]}
    />
  );
}
