import type { ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { Photo } from '@/api/generated/model';
import { useChosenTheme } from '@/lib/theme';

import { AppText } from './app-text';
import { CookiePhoto, CookieShape, DishIllustration } from './cookie-shape';
import { Sketch, type SketchName } from './hand-drawn';
import { Icon } from './icon';
import { Skeleton } from './skeleton';

const QUILT = [
  ['#ff7d95', '#23235c', 'scallop'],
  ['#23235c', '#ffe9a8', 'clover'],
  ['#ffe08a', '#23235c', 'burst'],
  ['#c9c4ff', '#23235c', 'scallop'],
  ['#23235c', '#ffb7c5', 'clover'],
  ['#ff7d95', '#23235c', 'scallop'],
] as const;

export function SavedGrid({ children }: { children: ReactNode }) {
  return <View style={styles.grid}>{children}</View>;
}

export function LoadingGrid() {
  return (
    <SavedGrid>
      {Array.from({ length: 6 }, (_, i) => (
        <View key={i} style={styles.placeholder}>
          <Skeleton height={155} rounded={70} />
        </View>
      ))}
    </SavedGrid>
  );
}

type Props = {
  index: number;
  title: string;
  subtitle?: string;
  kcal?: string;
  photo?: Photo;
  sketch?: SketchName;
  ingredients?: string;
  accessibilityLabel: string;
  onPress: () => void;
  onEdit?: () => void;
};

export function SavedTile({ index, title, subtitle, kcal, photo, sketch, ingredients, accessibilityLabel, onPress, onEdit }: Props) {
  const size = Math.min(240, Math.round(useWindowDimensions().width * 0.44));
  const [paper, ink, kind] = QUILT[index % QUILT.length];
  const dark = useChosenTheme() === 'dark';
  const background = dark ? ink : paper;
  const color = dark ? paper : ink;
  return (
    <View style={[styles.tile, { backgroundColor: background }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
        style={({ pressed }) => [styles.content, pressed && styles.pressed]}>
        {photo ? (
          <CookiePhoto size={size} uri={photo.url} cacheKey={photo.id} kind={kind} background={background} />
        ) : (
          <CookieShape size={size} kind={kind} color={color}>
            {sketch ? <Sketch name={sketch} size={size * 0.62} /> : (
              <DishIllustration name={`${title} ${ingredients ?? ''}`} size={size * 0.62} />
            )}
          </CookieShape>
        )}
        {kcal ? (
          <View style={[styles.badge, { backgroundColor: color }]}>
            <AppText numberOfLines={1} adjustsFontSizeToFit style={[styles.number, { color: background }]}>
              {kcal}
            </AppText>
          </View>
        ) : null}
        <View style={[styles.caption, onEdit && styles.editable]}>
          <AppText style={[styles.title, { color }]} numberOfLines={2}>
            {title}
          </AppText>
          {subtitle ? <AppText style={[styles.subtitle, { color }]} numberOfLines={2}>{subtitle}</AppText> : null}
        </View>
      </Pressable>
      {onEdit ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Edit ${title}`}
          style={({ pressed }) => [styles.edit, pressed && styles.pressed]}
          onPress={onEdit}>
          <View style={styles.editIcon}>
            <Icon name="edit" size={15} color="onPhoto" />
          </View>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  placeholder: { width: '50%', padding: 12 },
  tile: { width: '50%' },
  content: { alignItems: 'center', flex: 1, paddingTop: 6 },
  caption: { width: '100%', paddingHorizontal: 14, paddingVertical: 12, marginTop: 'auto' },
  editable: { paddingRight: 39 },
  title: { fontFamily: 'RoundedBold', fontSize: 15, lineHeight: 19 },
  subtitle: { fontSize: 12, lineHeight: 16 },
  badge: {
    position: 'absolute',
    top: 10,
    right: 10,
    maxWidth: '85%',
    paddingHorizontal: 12,
    borderRadius: 24,
  },
  number: { fontFamily: 'RoundedBlack', fontSize: 33, lineHeight: 42, letterSpacing: -1.5 },
  edit: { position: 'absolute', right: 0, bottom: 0, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  editIcon: { padding: 5, borderRadius: 14, backgroundColor: '#17173488' },
  pressed: { opacity: 0.65 },
});
