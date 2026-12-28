import { formatDistanceToNowStrict } from 'date-fns';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { describeError } from '@/api/client';
import type { TavernPost } from '@/api/generated/model';
import { spacing } from '@/constants/theme';
import { formatNumber } from '@/lib/meals';
import { usePendingPhoto } from '@/lib/photo-uploads';
import { aboutPost, hasMacros, useLikePost, useRemovePost } from '@/lib/tavern';
import { useColors } from '@/lib/theme';

import { AppText } from './app-text';
import { CookiePhoto, CookieShape, DishIllustration } from './cookie-shape';
import { showAlert } from './dialog';
import { Icon } from './icon';
import { MacroLine } from './macro-line';
import { photoSource } from './meal-photo';
import { PhotoPeek } from './photo-peek';
import { QualityStar } from './quality-star';
import { ShareCardSheet } from './share-card/share-card-sheet';

type Props = {
  post: TavernPost;
  index: number;
  /** Hide the cook row on the cook's own profile. */
  showCook?: boolean;
};

export function TavernCard({ post, index, showCook = true }: Props) {
  const colors = useColors();
  const width = Math.min(520, useWindowDimensions().width);
  const right = index % 2 === 1;
  const size = Math.round(width * 0.8);
  const [expanded, setExpanded] = useState(false);
  const router = useRouter();
  const [peeking, setPeeking] = useState(false);
  const [sharing, setSharing] = useState(false);
  const about = expanded ? aboutPost(post) : '';
  const pending = usePendingPhoto(post.id)?.photo;
  const photo = pending
    ? { source: { uri: pending.uri }, width: pending.width, height: pending.height }
    : post.photo
      ? { source: photoSource(post.photo), width: post.photo.width, height: post.photo.height }
      : null;
  const kcal = post.totals.kcal > 0 ? formatNumber(Math.round(post.totals.kcal)) : null;
  const kind = right ? 'clover' : 'scallop';

  return (
    <View style={[styles.card, { width }]}>
      <View style={[styles.row, right && styles.reverse]}>
        <View style={styles.imageSlot}>
          <View style={right ? styles.alignLeft : styles.alignRight}>
            {photo ? (
              <Pressable
                onPress={() => setPeeking(true)}
                accessibilityRole="imagebutton"
                accessibilityLabel={`Photo of ${post.name}. Opens it larger.`}>
                <CookiePhoto size={size} uri={photo.source.uri} cacheKey={pending ? undefined : post.photo?.id} background={colors.background} kind={kind} />
              </Pressable>
            ) : (
              <CookieShape size={size} kind={kind} color={right ? colors.accentFill : colors.surfaceMuted}>
                <DishIllustration name={post.name} size={size * 0.6} />
              </CookieShape>
            )}
          </View>
        </View>
        <View style={[styles.body, right ? styles.padLeft : styles.padRight]}>
          <LikeButton post={post} size={Math.round(width * 0.255)} />
          <Pressable
            onPress={() => setExpanded(!expanded)}
            accessibilityRole="button"
            accessibilityState={{ expanded }}
            accessibilityLabel={`${post.name}${kcal ? `, ${kcal} kcal` : ''}. Dish details`}
            style={({ pressed }) => pressed && styles.pressed}>
            {kcal ? (
              <AppText
                numberOfLines={1}
                adjustsFontSizeToFit
                style={[styles.kcal, { fontSize: width * 0.133, lineHeight: width * 0.15 }]}>
                {kcal}
              </AppText>
            ) : null}
            <AppText style={styles.title} numberOfLines={expanded ? undefined : 3}>
              {post.name}
            </AppText>
          </Pressable>
          {showCook ? (
            <Pressable
              onPress={() => router.push({ pathname: '/cook/[username]', params: { username: post.cook.username } })}
              accessibilityRole="link"
              accessibilityLabel={`Cook ${post.cook.username}. Opens their profile.`}
              style={({ pressed }) => [styles.cook, pressed && styles.pressed]}>
              <AppText style={styles.handle} numberOfLines={1}>@{post.cook.username}</AppText>
            </Pressable>
          ) : null}
          {post.mine ? (
            <View style={styles.actions}>
              <Pressable
                onPress={() => setSharing(true)}
                accessibilityRole="button"
                accessibilityLabel={`Share ${post.name} as a picture`}
                style={({ pressed }) => [styles.icon, pressed && styles.pressed]}>
                <Icon name="share" size={18} color="textSecondary" />
              </Pressable>
              <RemoveButton post={post} />
            </View>
          ) : null}
        </View>
      </View>
      {expanded ? (
        <View style={styles.details}>
          {about ? <AppText>{about}</AppText> : null}
          {hasMacros(post.totals) ? <MacroLine grams={post.totals} /> : null}
          <QualityStar totals={post.totals} />
          <AppText variant="caption" color="textSecondary">
            {post.tavernOnly ? 'Posted' : 'Pinned'} {formatDistanceToNowStrict(new Date(post.sharedAt), { addSuffix: true })}
          </AppText>
        </View>
      ) : null}
      {photo && peeking ? (
        <PhotoPeek
          visible
          onClose={() => setPeeking(false)}
          source={photo.source}
          width={photo.width}
          height={photo.height}
          title={post.name}
          subtitle={`@${post.cook.username}${kcal ? ` · ${kcal} kcal` : ''}`}
        />
      ) : null}
      {post.mine ? <ShareCardSheet post={post} visible={sharing} onClose={() => setSharing(false)} /> : null}
    </View>
  );
}

/** Takes your dish off the board: deletes a posted dish, or unpins a logged meal. */
function RemoveButton({ post }: { post: TavernPost }) {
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
            remove.mutate(undefined, { onError: (e) => showAlert('That didn’t work', describeError(e)) }),
        },
      ],
    );
  return (
    <Pressable
      onPress={confirm}
      disabled={remove.isPending}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={post.tavernOnly ? `Delete ${post.name}` : `Take ${post.name} off the Tavern`}
      style={({ pressed }) => [styles.icon, (pressed || remove.isPending) && styles.pressed]}>
      <Icon name="trash" size={18} color="textSecondary" />
    </Pressable>
  );
}

function likesLabel(count: number) {
  return `${count} ${count === 1 ? 'like' : 'likes'}`;
}

function LikeButton({ post, size }: { post: TavernPost; size: number }) {
  const colors = useColors();
  const like = useLikePost(post.id);
  const color = post.liked ? colors.onAccent : colors.background;
  const badge = (
    <CookieShape kind="burst" size={size} color={post.liked ? colors.accentFill : colors.text}>
      <AppText
        numberOfLines={1}
        adjustsFontSizeToFit
        style={[styles.count, { color, fontSize: size * 0.34, lineHeight: size * 0.38, width: size * 0.75 }]}>
        {formatNumber(post.likeCount)}
      </AppText>
      <AppText style={[styles.handle, { color }]}>{post.likeCount === 1 ? 'like' : 'likes'}</AppText>
    </CookieShape>
  );

  if (post.mine) {
    return <View accessible accessibilityLabel={likesLabel(post.likeCount)}>{badge}</View>;
  }
  return (
    <Pressable
      onPress={() => like.mutate({})}
      accessibilityRole="button"
      accessibilityState={{ selected: post.liked }}
      accessibilityLabel={`Like ${post.name}`}
      accessibilityValue={{ text: likesLabel(post.likeCount) }}
      style={({ pressed }) => pressed && styles.pressed}>
      {badge}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { alignSelf: 'center', overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center' },
  reverse: { flexDirection: 'row-reverse' },
  imageSlot: { width: '69%' },
  alignLeft: { alignSelf: 'flex-start' },
  alignRight: { alignSelf: 'flex-end' },
  body: { width: '31%', paddingVertical: spacing.sm },
  padLeft: { paddingLeft: 14 },
  padRight: { paddingRight: 14 },
  kcal: { fontFamily: 'RoundedBlack', letterSpacing: -2, marginTop: spacing.sm },
  title: { fontFamily: 'RoundedBold', fontSize: 17, lineHeight: 19 },
  handle: { fontFamily: 'RoundedBold', fontSize: 12, lineHeight: 16 },
  count: { fontFamily: 'RoundedBlack', textAlign: 'center', letterSpacing: -1 },
  cook: { paddingTop: 3, minHeight: 36 },
  actions: { flexDirection: 'row' },
  icon: { width: 42, height: 44, flexShrink: 1, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  details: { alignItems: 'flex-start', gap: spacing.sm, padding: spacing.lg },
});
