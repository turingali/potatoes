import { formatDistanceToNowStrict } from 'date-fns';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Image as PixelImage, Pressable, View } from 'react-native';

import { describeError } from '@/api/client';
import type { TavernPost } from '@/api/generated/model';
import { card, faded, spacing } from '@/constants/theme';
import { FOOD_SPRITES } from '@/lib/food-sprites';
import { mealSprite } from '@/lib/meal-sprite';
import { formatNumber } from '@/lib/meals';
import { useRouter } from '@/lib/navigation';
import { usePendingPhoto } from '@/lib/photo-uploads';
import { dishFromPost } from '@/lib/share-dish';
import { aboutPost, hasMacros, useRemovePost } from '@/lib/tavern';
import { themedStyles } from '@/lib/theme';

import { AppText } from './app-text';
import { showAlert } from './dialog';
import { HandButton } from './hand-button';
import { HandText } from './hand-drawn';
import { LikeButton } from './like-button';
import { MacroLine } from './macro-line';
import { photoSource } from './meal-photo';
import { PhotoPeek } from './photo-peek';
import { Print } from './print';
import { QualityStar } from './quality-star';
import { DishShareSheet } from './share-card/dish-share-sheet';

type Props = {
  post: TavernPost;
  /** Called once your own dish is off the board. */
  onRemoved: () => void;
};

/** One dish in full. Your own can be shared or taken down here. */
export function TavernCard({ post, onRemoved }: Props) {
  const styles = useStyles();
  const router = useRouter();
  const [peeking, setPeeking] = useState(false);
  const [sharing, setSharing] = useState(false);
  const when = formatDistanceToNowStrict(new Date(post.sharedAt), { addSuffix: true });
  const about = aboutPost(post);
  const pending = usePendingPhoto(post.id)?.photo;
  const photo = pending
    ? { source: { uri: pending.uri }, width: pending.width, height: pending.height }
    : post.photo
      ? { source: photoSource(post.photo), width: post.photo.width, height: post.photo.height }
      : null;
  const kcal = post.totals.kcal > 0 ? `${formatNumber(post.totals.kcal)} kcal` : null;
  const nutrition = kcal || hasMacros(post.totals);

  const openCook = () =>
    router.push({ pathname: '/cook/[username]', params: { username: post.cook.username } });

  return (
    <View style={styles.dish}>
      <Print
        tilt="1.5deg"
        pinned
        photo={
          photo ? (
            <Pressable
              onPress={() => setPeeking(true)}
              accessibilityRole="imagebutton"
              accessibilityLabel={`Photo of ${post.name}. Opens it larger.`}
              style={styles.flex}>
              <Image source={photo.source} style={styles.flex} contentFit="cover" transition={150} />
            </Pressable>
          ) : (
            <View style={styles.noPhoto}>
              <PixelImage
                source={{ uri: FOOD_SPRITES[mealSprite(post.name, post.items.map((i) => i.name))] }}
                style={styles.food}
                fadeDuration={0}
                accessible={false}
              />
            </View>
          )
        }>
        <HandText size={33} accessibilityRole="header">
          {post.name}
        </HandText>
        <View style={styles.row}>
          <View style={styles.cookLine}>
            <Pressable
              onPress={openCook}
              disabled={post.mine}
              hitSlop={12}
              accessibilityRole={post.mine ? 'text' : 'link'}
              accessibilityLabel={post.mine ? 'By you' : `Cook ${post.cook.username}. Opens their profile.`}
              style={({ pressed }) => [styles.flexShrink, pressed && styles.pressed]}>
              <AppText variant="caption" color="textSecondary" numberOfLines={1}>
                @{post.cook.username}
              </AppText>
            </Pressable>
            <AppText variant="caption" color="textSecondary">
              {' · '}
              {when}
            </AppText>
          </View>
          <LikeButton post={post} compact />
        </View>
      </Print>

      {photo ? (
        <PhotoPeek
          visible={peeking}
          onClose={() => setPeeking(false)}
          source={photo.source}
          width={photo.width}
          height={photo.height}
          title={post.name}
          subtitle={`@${post.cook.username}${kcal ? ` · ${kcal}` : ''}`}
        />
      ) : null}

      {about || nutrition ? (
        <View style={styles.details}>
          {about ? <AppText variant="body">{about}</AppText> : null}
          {nutrition ? (
            <View style={styles.numbers}>
              <View style={styles.flex}>
                {kcal ? <AppText variant="label">{kcal}</AppText> : null}
                {hasMacros(post.totals) ? <MacroLine grams={post.totals} /> : null}
              </View>
              <QualityStar totals={post.totals} />
            </View>
          ) : null}
        </View>
      ) : null}

      {post.mine ? (
        <View style={styles.actions}>
          <HandButton label="Share" hint={`Share ${post.name} as a picture`} onPress={() => setSharing(true)} />
          <RemoveButton post={post} onRemoved={onRemoved} />
        </View>
      ) : null}
      {post.mine ? (
        <DishShareSheet dish={dishFromPost(post, pending)} visible={sharing} onClose={() => setSharing(false)} />
      ) : null}
    </View>
  );
}

/** Takes your dish off the board: deletes a posted dish, or unpins a logged meal. */
function RemoveButton({ post, onRemoved }: { post: TavernPost; onRemoved: () => void }) {
  const remove = useRemovePost(post);
  const confirm = () =>
    showAlert(
      post.tavernOnly ? `Delete “${post.name}”?` : `Take “${post.name}” off the Tavern?`,
      post.tavernOnly ? 'Its photo and likes go too. You can’t undo this.' : 'The meal stays in your food log.',
      [
        { text: 'Keep it', style: 'cancel' },
        {
          text: post.tavernOnly ? 'Delete' : 'Take it off',
          style: 'destructive',
          onPress: () =>
            // Not mutate's callbacks: they're skipped once the dish is gone from the screen.
            void remove.mutateAsync().then(onRemoved, (e) => showAlert('That didn’t work', describeError(e))),
        },
      ],
    );
  return (
    <HandButton
      label={post.tavernOnly ? 'Delete' : 'Take down'}
      hint={post.tavernOnly ? `Delete ${post.name}` : `Take ${post.name} off the Tavern`}
      color="danger"
      onPress={confirm}
      disabled={remove.isPending}
    />
  );
}

const useStyles = themedStyles((colors) => ({
  dish: {
    gap: spacing.xl,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  cookLine: {
    flex: 1,
    flexDirection: 'row',
  },
  noPhoto: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  food: {
    width: 96,
    height: 96,
  },
  details: {
    ...card(colors),
    gap: spacing.sm,
    padding: spacing.lg,
  },
  numbers: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.xxl,
  },
  pressed: {
    opacity: faded.pressed,
  },
  flex: {
    flex: 1,
  },
  flexShrink: {
    flexShrink: 1,
  },
}));
