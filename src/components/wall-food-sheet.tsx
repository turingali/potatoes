import { format } from 'date-fns';
import { File, Paths } from 'expo-file-system';
import { Image } from 'expo-image';
import { launchImageLibraryAsync } from 'expo-image-picker';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { radius, spacing } from '@/constants/theme';
import { makeSticker, photoUri, type WallFood } from '@/lib/food-wall';
import { themedStyles } from '@/lib/theme';

import { AppText } from './app-text';
import { Button } from './button';
import { showAlert } from './dialog';

type Props = { food: WallFood; onClose: () => void; onNotFood: () => void };

/** One food from the wall: its cut-out, or the whole photo, and when it was taken. */
export function WallFoodSheet({ food, onClose, onNotFood }: Props) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [whole, setWhole] = useState(false);
  const [missing, setMissing] = useState(false);

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessible={false}>
        <Pressable
          style={[styles.sheet, { paddingBottom: insets.bottom + spacing.xl }]}
          onPress={() => {}}
          accessible={false}
          accessibilityViewIsModal>
          <View style={{ height: Math.min(height * 0.5, 360) }}>
            {missing ? (
              <View style={styles.missing}>
                <AppText variant="body" color="textSecondary">
                  This photo can’t be opened any more.
                </AppText>
              </View>
            ) : (
              <Image
                source={{ uri: whole ? photoUri(food) : food.uri }}
                style={styles.fill}
                contentFit="contain"
                cachePolicy="memory"
                transition={150}
                onError={() => setMissing(true)}
                accessibilityLabel={whole ? 'The whole photo' : 'The food, cut out'}
              />
            )}
          </View>
          <AppText variant="body" color="textSecondary" style={styles.when}>
            {food.manual ? 'Added ' : ''}{format(food.taken, "EEEE, d MMMM yyyy 'at' h:mm a")}
          </AppText>
          <View style={styles.actions}>
            {!food.manual ? <Button
              label={whole ? 'See cut-out' : 'See photo'}
              variant="secondary"
              onPress={() => {
                setMissing(false);
                setWhole(!whole);
              }}
            /> : null}
            <Button label={food.manual ? 'Remove' : 'Not food'} variant="secondary" onPress={onNotFood} />
            <Button label="Done" onPress={onClose} />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

type Sticker = Awaited<ReturnType<typeof makeSticker>>;

export function AddWallFood({ onClose }: { onClose: () => void }) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [sticker, setSticker] = useState<Sticker>();
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let cancelled = false;
    let result: Sticker | undefined;
    const pick = async () => {
      try {
        const picked = await launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, allowsEditing: true });
        if (picked.canceled) return cancelled ? undefined : onClose();
        const { uri } = picked.assets[0];
        try {
          if (cancelled) return;
          result = await makeSticker(uri, () => cancelled);
        } finally {
          if (uri.startsWith(`${Paths.cache.uri.replace(/\/$/, '')}/`)) {
            try { new File(uri).delete(); } catch {}
          }
        }
        if (cancelled) result.discard();
        else setSticker(result);
      } catch {
        if (!cancelled) setFailed(true);
      }
    };
    const timer = setTimeout(() => void pick(), 0);
    return () => {
      clearTimeout(timer);
      cancelled = true;
      result?.discard();
    };
  }, [onClose]);

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.xl }]}>
          <AppText variant="heading" style={styles.when}>Add missed food</AppText>
          {failed ? (
            <AppText style={styles.when}>Couldn’t make a sticker. Check your storage or try a closer crop.</AppText>
          ) : sticker ? (
            <>
              <Image source={{ uri: sticker.uri }} contentFit="contain" cachePolicy="none"
                style={{ height: Math.min(height * 0.4, 320) }} accessibilityLabel="Sticker preview"
                onLoad={() => setReady(true)} onError={() => setFailed(true)} />
              <AppText color="textSecondary" style={styles.when}>
                Check that only food is visible. This sticker is checked for duplicates on your phone.
              </AppText>
            </>
          ) : <ActivityIndicator />}
          <View style={styles.actions}>
            <Button variant="secondary" label={failed ? 'Close' : 'Cancel'} onPress={onClose} />
            {sticker && !failed ? (
              <Button label="Add to wall" disabled={!ready} onPress={() => {
                const added = sticker.add();
                onClose();
                if (added === 'duplicate') showAlert('Already on your wall', 'This sticker looks like one you already have.');
                if (added === 'failed') showAlert('Couldn’t save sticker', 'Check your phone’s storage and try again.');
              }} />
            ) : null}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const useStyles = themedStyles((colors) => ({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: colors.scrim,
  },
  sheet: {
    gap: spacing.lg,
    paddingTop: spacing.xl,
    paddingHorizontal: spacing.lg,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    backgroundColor: colors.surface,
  },
  fill: {
    flex: 1,
  },
  missing: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  when: {
    textAlign: 'center',
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.sm,
  },
}));
