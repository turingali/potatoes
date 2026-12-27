import { useLocalSearchParams, useRouter } from 'expo-router';

import { Button } from '@/components/button';
import { SwipeTabs } from '@/components/swipe-tabs';
import { useTabBarSpace } from '@/components/tab-bar';
import { TavernFeed } from '@/components/tavern-feed';
import { spacing } from '@/constants/theme';

type TavernTab = 'cooks' | 'you';

/** Everyone else's dishes and your own, side by side. The tab lives in the URL (?tab=you). */
export default function TavernScreen() {
  const router = useRouter();
  const tabBarSpace = useTabBarSpace();
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const post = () => router.push('/post-dish');

  return (
    <SwipeTabs<TavernTab>
      selected={tab === 'you' ? 'you' : 'cooks'}
      onSelect={(key) => router.setParams({ tab: key === 'you' ? 'you' : undefined })}
      action={<Button label="Post" icon="add" compact onPress={post} />}
      tabs={[
        {
          key: 'cooks',
          label: 'Other cooks',
          page: (
            <TavernFeed
              source={{ who: 'others' }}
              paddingTop={spacing.lg}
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
          label: 'You',
          page: (
            <TavernFeed
              source={{ who: 'mine' }}
              paddingTop={spacing.lg}
              paddingBottom={tabBarSpace}
              empty={{
                title: 'You haven’t posted yet',
                description: 'Made something good? Show it off.',
                action: { label: 'Post a dish', onPress: post },
              }}
            />
          ),
        },
      ]}
    />
  );
}
