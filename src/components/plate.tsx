import { Image } from 'expo-image';
import { Pressable, StyleSheet, View } from 'react-native';

import { border, iconSize, palettes, spacing } from '@/constants/theme';
import type { PhotoDraft } from '@/lib/photos';
import { themedStyles } from '@/lib/theme';

import { Icon } from './icon';
import { photoSource } from './meal-photo';

export const PLATE = 92;
const RIM = 9;
const ROUND = PLATE - RIM * 2 - border.picked * 2;
const BADGE = 26;

export function PhotoPlate({ photo, onPress, disabled }: {
  photo: PhotoDraft;
  onPress: () => void;
  disabled: boolean;
}) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={photo ? 'Retake photo' : 'Take photo'}
      accessibilityState={{ disabled, busy: disabled }}
      style={({ pressed }) => [styles.plate, pressed && styles.pressed]}>
      <View style={styles.rim} />
      {photo ? (
        <Image
          source={photo.kind === 'saved' ? photoSource(photo.photo) : { uri: photo.picked.uri }}
          style={styles.photo}
          contentFit="cover"
        />
      ) : (
        <Icon name="camera" size={iconSize.lg} color="backdrop" />
      )}
      {photo ? (
        <View style={[styles.badge]}>
          <View style={styles.badgeFill}>
            <Icon name="camera" size={iconSize.sm} color="onAccent" />
          </View>
        </View>
      ) : null}
    </Pressable>
  );
}

/** China stays white in the dark. */
const china = palettes.day;

const useStyles = themedStyles((colors) => ({
  plate: {
    width: PLATE,
    height: PLATE,
    borderRadius: PLATE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: china.surface,
    boxShadow: `0px 5px 16px ${colors.shadow}33`,
  },
  pressed: {
    transform: [{ scale: 0.94 }],
  },
  rim: {
    ...StyleSheet.absoluteFill,
    margin: RIM,
    borderRadius: PLATE / 2,
    borderWidth: border.picked,
    borderColor: china.surfaceMuted,
  },
  badge: {
    position: 'absolute',
    bottom: -spacing.xs / 2,
    right: -spacing.xs / 2,
    padding: spacing.xs,
    borderRadius: BADGE,
    backgroundColor: colors.surface,
  },
  badgeFill: {
    width: BADGE,
    height: BADGE,
    borderRadius: BADGE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentFill,
  },
  photo: {
    width: ROUND,
    height: ROUND,
    borderRadius: ROUND / 2,
  },
}));
