import { Image } from 'expo-image';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import type { Photo } from '@/api/generated/model';
import { border, iconSize, radius, spacing } from '@/constants/theme';
import { pickPhoto, type PhotoDraft } from '@/lib/photos';
import { themedStyles, useColors } from '@/lib/theme';

import { AppText } from './app-text';
import { Button } from './button';
import { showAlert } from './dialog';
import { Icon, type IconName } from './icon';

type Props = {
  value: PhotoDraft;
  onChange: (value: PhotoDraft) => void;
  disabled?: boolean;
};

/** Takes or chooses a photo. `ask` lets the person pick which. */
export function usePhotoPicker(onChange: (value: PhotoDraft) => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pick = async (source: 'camera' | 'library') => {
    setBusy(true);
    setError(null);
    try {
      const picked = await pickPhoto(source);
      if (picked) onChange({ kind: 'picked', picked });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const ask = (title: string) =>
    showAlert(title, 'Take or choose a photo, then crop it to fit.', [
      { text: 'Take photo', onPress: () => pick('camera') },
      { text: 'Choose photo', onPress: () => pick('library') },
      { text: 'Cancel', style: 'cancel' },
    ]);

  return { busy, error, pick, ask };
}

/** The photo section of the meal sheet. Changes are kept here until the meal is saved. */
export function MealPhotoField({ value, onChange, disabled }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const { busy, error, pick, ask } = usePhotoPicker(onChange);

  return (
    <View style={styles.section}>
      {value ? (
        <>
          <View>
            <Image
              source={value.kind === 'saved' ? photoSource(value.photo) : { uri: value.picked.uri }}
              style={[styles.preview, { aspectRatio: previewRatio(value) }]}
              contentFit="cover"
              transition={150}
              accessibilityLabel="Your photo"
            />
            {busy ? (
              <View style={styles.busyOverlay}>
                <ActivityIndicator color={colors.onPhoto} />
              </View>
            ) : null}
          </View>
          <View style={styles.actions}>
            <Button
              label="Change photo"
              variant="secondary"
              compact
              icon="camera"
              onPress={() => ask('Change photo')}
              disabled={busy || disabled}
            />
            <Button label="Remove photo" variant="ghost" compact onPress={() => onChange(null)} disabled={busy || disabled} />
          </View>
        </>
      ) : (
        <View style={styles.empty}>
          <PickButton icon="camera" label="Take photo" onPress={() => pick('camera')} disabled={busy || disabled} />
          <View style={styles.emptyDivider} />
          <PickButton icon="photo" label="Choose photo" onPress={() => pick('library')} disabled={busy || disabled} />
          {busy ? (
            <View style={[styles.busyOverlay, styles.busyLight]}>
              <ActivityIndicator color={colors.accent} />
            </View>
          ) : null}
        </View>
      )}
      {error ? (
        <AppText variant="caption" color="danger" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

export function PickButton({
  icon,
  label,
  onPress,
  disabled,
  compact,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  compact?: boolean;
}) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.pick, compact ? styles.compact : styles.grow, pressed && styles.pickPressed]}
    >
      <Icon name={icon} size={compact ? iconSize.md : iconSize.lg} color="accent" />
      <AppText variant={compact ? 'caption' : 'label'} color="accent">
        {label}
      </AppText>
    </Pressable>
  );
}

/** Signed URLs change on every fetch; caching by photo ID keeps images from re-downloading. */
export function photoSource(photo: Photo) {
  return { uri: photo.url, cacheKey: photo.id };
}

function previewRatio(value: NonNullable<PhotoDraft>) {
  const { width, height } = value.kind === 'saved' ? value.photo : value.picked;
  const ratio = width && height ? width / height : 4 / 3;
  return Math.min(Math.max(ratio, 0.8), 1.8); // keep very tall or wide photos reasonable
}

const useStyles = themedStyles((colors) => ({
  section: {
    gap: spacing.sm,
  },
  preview: {
    width: '100%',
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceMuted,
  },
  busyOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.lg,
    backgroundColor: colors.photoBusy,
  },
  busyLight: {
    backgroundColor: `${colors.surface}B3`,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  empty: {
    flexDirection: 'row',
    minHeight: 88,
    borderRadius: radius.lg,
    borderWidth: border.touch,
    borderStyle: 'dashed',
    borderColor: colors.accent,
    overflow: 'hidden',
  },
  emptyDivider: {
    width: border.hold,
    backgroundColor: colors.border,
    marginVertical: spacing.md,
  },
  grow: {
    flex: 1,
  },
  compact: {
    borderWidth: border.touch,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm,
  },
  pick: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  pickPressed: {
    backgroundColor: colors.accentSoft,
  },
}));
