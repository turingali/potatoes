import { Image } from 'expo-image';
import { Pressable, View } from 'react-native';

import { faded, radius, spacing } from '@/constants/theme';
import { formatNumber } from '@/lib/meals';
import { useTavernFeed } from '@/lib/tavern';
import { themedStyles } from '@/lib/theme';

import { AppText } from './app-text';
import { HandButton } from './hand-button';
import { HandText, Sketch } from './hand-drawn';
import { MarkerLine } from './hand-tabs';
import { photoSource } from './meal-photo';

const LEFT = { rotate: '-13deg', x: -22 };
const MIDDLE = { rotate: '-1deg', x: 0 };
const RIGHT = { rotate: '12deg', x: 22 };
/** Where each photo lies, back to front, for one, two or three photos. */
const FANS = [[MIDDLE], [LEFT, RIGHT], [LEFT, MIDDLE, RIGHT]];

type Props = { live: boolean; onOpen: () => void; onPost: () => void };

/** What's written on the My dishes note: your latest photos, and how your dishes are doing. */
export function MyDishesNote({ live, onOpen, onPost }: Props) {
  const styles = useStyles();
  const feed = useTavernFeed({ who: 'mine' }, { live });
  const posts = feed.data?.pages.flatMap((p) => p.posts) ?? [];
  const photos = posts.flatMap((p) => (p.photo ? [p.photo] : [])).slice(0, 3).reverse();
  const likes = posts.reduce((sum, p) => sum + p.likeCount, 0);
  const dishes = `${posts.length} ${posts.length === 1 ? 'dish' : 'dishes'}`;
  const summary = !feed.data
    ? ' '
    : posts.length === 0
      ? 'Nothing here yet'
      : feed.hasNextPage
        ? `${posts.length}+ dishes`
        : `${dishes} · ${formatNumber(likes)} ${likes === 1 ? 'like' : 'likes'}`;

  return (
    <>
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={`My dishes. ${summary}`}
        style={({ pressed }) => pressed && styles.pressed}>
        <View style={styles.fan}>
          {photos.length ? (
            photos.map((photo, i) => {
              const { rotate, x } = FANS[photos.length - 1][i];
              return (
                <Image
                  key={photo.id}
                  source={photoSource(photo)}
                  style={[styles.photo, { transform: [{ translateX: x }, { rotate }] }]}
                  contentFit="cover"
                  transition={150}
                />
              );
            })
          ) : feed.isPending ? (
            FANS[2].map(({ rotate, x }) => (
              <View key={x} style={[styles.photo, { transform: [{ translateX: x }, { rotate }] }]} />
            ))
          ) : (
            <Sketch name="pot" size={88} />
          )}
        </View>
        <View style={styles.title}>
          <HandText size={27}>My dishes</HandText>
          <MarkerLine />
        </View>
        <AppText variant="caption" color="textSecondary">
          {summary}
        </AppText>
      </Pressable>
      <View style={styles.post}>
        <HandButton label="Post" hint="Post a dish" color="accent" onPress={onPost} />
      </View>
    </>
  );
}

const useStyles = themedStyles((colors) => ({
  fan: {
    aspectRatio: 0.94,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photo: {
    position: 'absolute',
    width: '64%',
    aspectRatio: 1,
    borderWidth: 3,
    borderRadius: radius.sm,
    borderColor: colors.surface,
    backgroundColor: colors.surfaceMuted,
  },
  title: {
    alignSelf: 'flex-start',
    paddingBottom: 7,
    marginBottom: spacing.xs,
  },
  post: {
    alignSelf: 'flex-end',
  },
  pressed: {
    opacity: faded.pressed,
  },
}));
