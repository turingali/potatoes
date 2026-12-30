import { useLocalSearchParams, useNavigation } from 'expo-router';
import { ActivityIndicator, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { describeError } from '@/api/client';
import { StateMessage } from '@/components/state-message';
import { TavernCard } from '@/components/tavern-card';
import { spacing } from '@/constants/theme';
import { useRouter } from '@/lib/navigation';
import { useBoardDish, type DishParams } from '@/lib/tavern';
import { useColors } from '@/lib/theme';

/** One dish off the board, with its nutrition and what its cook wrote. Read from the board it was opened on. */
export default function DishScreen() {
  const colors = useColors();
  const router = useRouter();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<DishParams>();
  const { feed, post, looking } = useBoardDish(params);

  // Removing takes a moment; by then they may have gone somewhere else.
  const leave = () => {
    if (navigation.isFocused()) router.back();
  };

  return (
    <ScrollView
      contentContainerStyle={{
        paddingHorizontal: spacing.lg,
        paddingTop: spacing.xl,
        paddingBottom: insets.bottom + spacing.xl,
      }}>
      {post ? (
        <TavernCard post={post} onShare={() => router.push({ pathname: '/share-dish', params })} onRemoved={leave} />
      ) : feed.isPending || looking ? (
        <ActivityIndicator color={colors.textSecondary} />
      ) : feed.isError ? (
        <StateMessage
          title="Couldn't load this dish"
          description={describeError(feed.error)}
          action={{ label: 'Try again', icon: 'refresh', onPress: () => void feed.refetch() }}
        />
      ) : (
        <StateMessage title="This dish isn’t on the board" description="Its cook may have taken it down." />
      )}
    </ScrollView>
  );
}
