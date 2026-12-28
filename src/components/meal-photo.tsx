import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import type { Photo } from '@/api/generated/model';
import { radius, spacing } from '@/constants/theme';
import { pickPhoto, type PhotoDraft } from '@/lib/photos';
import { themedStyles, useColors } from '@/lib/theme';

import { AppText } from './app-text';
import { CookiePhoto, CookieShape } from './cookie-shape';
import { showAlert } from './dialog';
import { Icon, type IconName } from './icon';

type Props = {
  value: PhotoDraft;
  onChange: (value: PhotoDraft) => void;
  disabled?: boolean;
  badge?: ReactNode;
};

/** The photo section of the meal sheet. Changes are kept here until the meal is saved. */
export function MealPhotoField({ value, onChange, disabled, badge }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [width, setWidth] = useState(0);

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

  const replace = () =>
    showAlert('Change photo', 'Take or choose a photo, then crop it to fit.', [
      { text: 'Take photo', onPress: () => pick('camera') },
      { text: 'Choose photo', onPress: () => pick('library') },
      { text: 'Remove photo', style: 'destructive', onPress: () => onChange(null) },
      { text: 'Cancel', style: 'cancel' },
    ]);

  return (
    <View style={styles.section}>
      <View style={styles.stage} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {value ? (
          <Pressable
            onPress={replace}
            disabled={busy || disabled}
            accessibilityRole="button"
            accessibilityLabel="Change or remove meal photo"
            style={styles.preview}>
            {width > 0 ? (
              <CookiePhoto
                kind="clover"
                uri={value.kind === 'saved' ? value.photo.url : value.picked.uri}
                cacheKey={value.kind === 'saved' ? value.photo.id : undefined}
                size={width}
                background={colors.background}
              />
            ) : null}
            <View style={styles.edit}>
              <Icon name="camera" size={19} color="text" />
              <AppText variant="label">Change</AppText>
            </View>
          </Pressable>
        ) : (
          <View style={[styles.empty, !!badge && styles.withBadge]}>
            <PickButton icon="camera" label="Take photo" onPress={() => pick('camera')} disabled={busy || disabled} />
            <PickButton icon="photo" label="Choose photo" onPress={() => pick('library')} disabled={busy || disabled} />
          </View>
        )}
        {badge ? <View style={[styles.badge, !!value && styles.overPhoto]}>{badge}</View> : null}
        {busy ? (
          <View style={styles.busyOverlay}>
            <ActivityIndicator color={colors.onPhoto} />
          </View>
        ) : null}
      </View>
      {error ? (
        <AppText variant="caption" color="danger" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

function PickButton({ icon, label, onPress, disabled }: { icon: IconName; label: string; onPress: () => void; disabled?: boolean }) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.pick, pressed && styles.pickPressed]}>
      <CookieShape kind={icon === 'camera' ? 'scallop' : 'clover'} color={colors.surface} size={54}>
        <Icon name={icon} size={24} color="text" />
      </CookieShape>
      <AppText variant="label" color="text" style={styles.pickLabel}>
        {label}
      </AppText>
    </Pressable>
  );
}

/** Signed URLs change on every fetch; caching by photo ID keeps images from re-downloading. */
export function photoSource(photo: Photo) {
  return { uri: photo.url, cacheKey: photo.id };
}

const useStyles = themedStyles((colors) => ({
  section: {
    gap: spacing.sm,
  },
  stage: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
  },
  preview: {
    aspectRatio: 1.16,
    width: '100%',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  badge: {
    position: 'absolute',
    left: -6,
    bottom: 0,
  },
  overPhoto: {
    bottom: -14,
  },
  busyOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.lg,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  edit: {
    position: 'absolute',
    right: spacing.xs,
    bottom: spacing.md,
    borderRadius: radius.pill,
    alignItems: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    gap: spacing.sm,
  },
  empty: {
    flexDirection: 'row',
    minHeight: 112,
    borderRadius: 56,
    backgroundColor: colors.surfaceMuted,
    paddingHorizontal: spacing.sm,
  },
  withBadge: {
    paddingLeft: 105,
  },
  pick: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    borderRadius: 48,
  },
  pickPressed: {
    backgroundColor: colors.accentSoft,
  },
  pickLabel: {
    textAlign: 'center',
  },
}));
