import { format } from 'date-fns';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { withScreenTheme } from '@/components/screen-theme';
import { describeError } from '@/api/client';
import { useGetCook } from '@/api/generated/endpoints';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { CookBadge } from '@/components/cook-badge';
import { CookieShape } from '@/components/cookie-shape';
import { Skeleton } from '@/components/skeleton';
import { TavernFeed } from '@/components/tavern-feed';
import { spacing } from '@/constants/theme';
import { themedStyles, useColors } from '@/lib/theme';

/** A cook's character card and the dishes they've pinned. */
function CookScreen() {
  const styles = useStyles();
  const colors = useColors();
  const { username } = useLocalSearchParams<{ username: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const cook = useGetCook(username);

  const header = (
    <View style={styles.card}>
      <CookieShape size={86} color={colors.accentFill} kind="scallop">
        <CookBadge username={username} pictureUrl={cook.data?.cook.pictureUrl} size={64} />
      </CookieShape>
      <View style={styles.text}>
        <AppText variant="heading" style={styles.username} numberOfLines={1} adjustsFontSizeToFit>
          @{username}
        </AppText>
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
      <Stack.Screen options={{ title: 'Tavern', headerStyle: { backgroundColor: colors.background }, headerTintColor: colors.text, headerShadowVisible: false }} />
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
    borderRadius: 32,
    backgroundColor: colors.surface,
  },
  username: {
    fontFamily: 'RoundedBlack',
    fontSize: 28,
    lineHeight: 32,
    letterSpacing: -1,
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

export default withScreenTheme(CookScreen);
