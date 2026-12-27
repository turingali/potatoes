import { format } from 'date-fns';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { describeError } from '@/api/client';
import { useGetCook } from '@/api/generated/endpoints';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { CookBadge } from '@/components/cook-badge';
import { PixelText } from '@/components/pixel';
import { Skeleton } from '@/components/skeleton';
import { TavernFeed } from '@/components/tavern-feed';
import { spacing } from '@/constants/theme';
import { themedStyles } from '@/lib/theme';

/** A cook's character card and the dishes they've pinned. */
export default function CookScreen() {
  const styles = useStyles();
  const { username } = useLocalSearchParams<{ username: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const cook = useGetCook(username);

  const header = (
    <View style={styles.card}>
      <CookBadge username={username} pictureUrl={cook.data?.cook.pictureUrl} size={64} />
      <View style={styles.text}>
        <PixelText size={12} bold numberOfLines={1}>
          @{username.toUpperCase()}
        </PixelText>
        {cook.isPending ? (
          <Skeleton width={160} height={16} />
        ) : cook.isError ? (
          <AppText variant="caption" color="danger">
            {describeError(cook.error)}
          </AppText>
        ) : (
          <AppText variant="caption" color="textSecondary">
            {cook.data.pinnedCount} {cook.data.pinnedCount === 1 ? 'dish' : 'dishes'} pinned · cooking since{' '}
            {format(new Date(cook.data.joinedAt), 'MMM yyyy')}
            {cook.data.mine ? ' · this is you' : ''}
          </AppText>
        )}
        {cook.data?.mine ? (
          <View style={styles.edit}>
            <Button label="Change cook name" variant="secondary" compact icon="edit" onPress={() => router.push('/cook-name')} />
          </View>
        ) : null}
      </View>
    </View>
  );

  return (
    <>
      <Stack.Screen options={{ title: `@${username}` }} />
      <TavernFeed
        source={{ username }}
        header={header}
        paddingTop={spacing.lg}
        paddingBottom={insets.bottom + spacing.xl}
        empty={{ title: 'No dishes pinned yet', description: 'When this cook pins a dish, it shows up here.' }}
      />
    </>
  );
}

const useStyles = themedStyles((colors) => ({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    padding: spacing.lg,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  text: {
    flex: 1,
    gap: spacing.xs,
  },
  edit: {
    alignItems: 'flex-start',
    marginTop: spacing.xs,
  },
}));
