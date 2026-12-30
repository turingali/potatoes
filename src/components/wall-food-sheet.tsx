import { format } from 'date-fns';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Modal, Pressable, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { radius, spacing } from '@/constants/theme';
import { photoUri, type WallFood } from '@/lib/food-wall';
import { themedStyles } from '@/lib/theme';

import { AppText } from './app-text';
import { Button } from './button';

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
            {format(food.taken, "EEEE, d MMMM yyyy 'at' h:mm a")}
          </AppText>
          <View style={styles.actions}>
            <Button
              label={whole ? 'See cut-out' : 'See photo'}
              variant="secondary"
              onPress={() => {
                setMissing(false);
                setWhole(!whole);
              }}
            />
            <Button label="Not food" variant="secondary" onPress={onNotFood} />
            <Button label="Done" onPress={onClose} />
          </View>
        </Pressable>
      </Pressable>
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
